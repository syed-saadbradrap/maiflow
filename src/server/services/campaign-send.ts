import { prisma } from "@/lib/db/prisma";
import { createLogger } from "@/lib/logger";
import { createEmailProvider } from "@/lib/email/providers";
import { renderMarketingEmail, buildListUnsubscribeHeaders } from "@/lib/email/compliance";
import { personalizeTemplate } from "@/lib/email/personalize";
import { injectEmailTracking } from "@/lib/email/tracking";
import {
  ensureCampaignLinks,
  recordCampaignDeliveredEvent,
  recordCampaignSentEvent,
} from "@/server/services/tracking";
import { signUnsubscribeToken } from "@/lib/crypto/secrets";
import type { AudienceConfig } from "@/lib/validations/campaigns";
import { iterateAudienceContacts } from "@/server/services/campaign-audience";
import { enqueueRecipientBatch } from "@/server/services/campaign-queue";

const log = createLogger("campaign-send");

function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

export async function dispatchCampaign(params: {
  organizationId: string;
  campaignId: string;
  resume?: boolean;
  /** Materialize recipients but do not enqueue/process send batches (tests / staged sends). */
  skipEnqueue?: boolean;
}) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: params.campaignId, organizationId: params.organizationId },
  });
  if (!campaign) return;
  if (["cancelled", "sent", "draft", "failed"].includes(campaign.status)) return;
  if (campaign.status === "paused" && !params.resume) return;
  if (!["queued", "sending", "scheduled", "paused"].includes(campaign.status)) return;

  if (campaign.status === "scheduled") {
    if (campaign.scheduledAt && campaign.scheduledAt.getTime() > Date.now()) {
      return;
    }
  }

  const settings = await prisma.organizationSettings.findUnique({
    where: { organizationId: params.organizationId },
  });
  const batchSize = settings?.campaignBatchSize ?? 100;

  await prisma.campaign.update({
    where: { id: campaign.id },
    data: {
      status: "sending",
      sendStartedAt: campaign.sendStartedAt ?? new Date(),
    },
  });

  // Reclaim orphans left by a crashed inline send (e.g. tracking upsert failure).
  await prisma.campaignRecipient.updateMany({
    where: {
      campaignId: campaign.id,
      organizationId: params.organizationId,
      status: "sending",
    },
    data: { status: "queued", sendingAt: null },
  });

  // Materialize recipients in streaming batches (idempotent via unique email / idempotency key).
  // Also runs on resume so a pause mid-materialization can finish safely.
  const audienceConfig = (campaign.audienceConfig ?? {
    listIds: [],
    segmentIds: [],
    tagIds: [],
    excludeListIds: [],
    includeAllSubscribed: false,
  }) as AudienceConfig;

  const seenEmails = new Set<string>();
  let created = 0;
  let skippedDuplicates = 0;

  for await (const contacts of iterateAudienceContacts(
    params.organizationId,
    audienceConfig,
    batchSize,
  )) {
    const latest = await prisma.campaign.findUnique({ where: { id: campaign.id } });
    if (!latest || ["paused", "cancelled"].includes(latest.status)) {
      log.info({ campaignId: campaign.id, status: latest?.status }, "Stopping materialization");
      return;
    }

    const rows = [];
    for (const contact of contacts) {
      const email = contact.email.trim().toLowerCase();
      if (seenEmails.has(email)) {
        skippedDuplicates += 1;
        continue;
      }
      seenEmails.add(email);
      rows.push({
        organizationId: params.organizationId,
        campaignId: campaign.id,
        contactId: contact.id,
        email,
        status: "queued" as const,
        idempotencyKey: `${campaign.id}:${campaign.sendGeneration}:${email}`,
        personalization: {
          first_name: contact.firstName,
          last_name: contact.lastName,
          email,
          company: contact.company,
        },
      });
    }

    if (rows.length) {
      const result = await prisma.campaignRecipient.createMany({
        data: rows,
        skipDuplicates: true,
      });
      created += result.count;
    }
  }

  if (!params.resume || created > 0) {
    const queuedCount = await prisma.campaignRecipient.count({
      where: { campaignId: campaign.id, status: "queued" },
    });
    const totalRecipients = await prisma.campaignRecipient.count({
      where: { campaignId: campaign.id },
    });
    await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        recipientCount: totalRecipients,
        queuedCount,
        ...(params.resume
          ? {}
          : {
              skippedCount: skippedDuplicates,
            }),
      },
    });
  }

  if (params.skipEnqueue) {
    return;
  }

  // Snapshot queued recipient IDs before processing so inline Redis fallbacks
  // cannot mutate the discovery cursor mid-pass.
  const batches: string[][] = [];
  let cursor: string | undefined;
  for (;;) {
    const recipients = await prisma.campaignRecipient.findMany({
      where: {
        campaignId: campaign.id,
        organizationId: params.organizationId,
        status: "queued",
        ...(cursor ? { id: { gt: cursor } } : {}),
      },
      take: batchSize,
      orderBy: { id: "asc" },
      select: { id: true },
    });

    if (recipients.length === 0) break;
    batches.push(recipients.map((recipient) => recipient.id));
    cursor = recipients[recipients.length - 1]?.id;
    if (recipients.length < batchSize) break;
  }

  for (const recipientIds of batches) {
    const latest = await prisma.campaign.findUnique({ where: { id: campaign.id } });
    if (!latest || ["paused", "cancelled"].includes(latest.status)) {
      return;
    }

    await enqueueRecipientBatch({
      organizationId: params.organizationId,
      campaignId: campaign.id,
      recipientIds,
    });
  }
}

export async function processRecipientBatch(params: {
  organizationId: string;
  campaignId: string;
  recipientIds: string[];
}) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: params.campaignId, organizationId: params.organizationId },
    include: { providerConfig: true },
  });
  if (!campaign) return;
  if (["paused", "cancelled", "sent"].includes(campaign.status)) return;

  const settings = await prisma.organizationSettings.findUnique({
    where: { organizationId: params.organizationId },
  });
  if (!settings?.mailingAddress) {
    throw new Error("Mailing address missing");
  }

  let providerRecord = campaign.providerConfig;
  if (!providerRecord || !providerRecord.isActive) {
    providerRecord = await prisma.emailProviderConfig.findFirst({
      where: { organizationId: params.organizationId, isActive: true, isDefault: true },
    });
  }
  if (!providerRecord) {
    throw new Error("No active provider");
  }

  const allowLiveSending =
    process.env.ENABLE_EMAIL_SENDING === "true" || providerRecord.type === "development";
  const provider = createEmailProvider({
    organizationId: params.organizationId,
    type: providerRecord.type,
    secretsEncrypted: providerRecord.secretsEncrypted,
    allowLiveSending,
  });

  const rateLimit = Math.max(
    1,
    campaign.providerConfig?.rateLimitPerSecond ??
      providerRecord.rateLimitPerSecond ??
      settings.campaignRatePerSecond ??
      10,
  );
  // Pace by earliest next-send time so SMTP latency counts toward the rate window
  // (no fixed sleep after every email, and nothing after the last one).
  const minIntervalMs = Math.ceil(1000 / rateLimit);
  let nextAllowedAt = 0;

  const recipients = await prisma.campaignRecipient.findMany({
    where: {
      id: { in: params.recipientIds },
      campaignId: params.campaignId,
      organizationId: params.organizationId,
      status: "queued",
    },
  });

  const contactIds = [
    ...new Set(recipients.map((r) => r.contactId).filter((id): id is string => Boolean(id))),
  ];
  const contacts =
    contactIds.length > 0
      ? await prisma.contact.findMany({
          where: { id: { in: contactIds }, organizationId: params.organizationId },
          select: { id: true, status: true, suppressed: true, consentStatus: true },
        })
      : [];
  const contactById = new Map(contacts.map((c) => [c.id, c]));

  const { assertSubscriptionUsable } = await import("@/server/services/entitlements");
  const { getUsageSnapshot, incrementEmailUsage } = await import("@/server/services/usage");
  const { dispatchOutboundWebhookEvent } = await import("@/server/services/outbound-webhooks");

  await assertSubscriptionUsable(params.organizationId);
  const usage = await getUsageSnapshot(params.organizationId);
  let remainingPlanEmails = Math.max(0, usage.limits.emailLimit - usage.emailsSent);

  const retryableRecipientIds: string[] = [];
  const dailyLimit = providerRecord.dailyLimit;
  let remainingToday: number | null = null;
  if (dailyLimit && dailyLimit > 0) {
    const { countProviderSendsToday } = await import("@/server/services/email-providers");
    const sentToday = await countProviderSendsToday(params.organizationId, providerRecord.id);
    remainingToday = Math.max(0, dailyLimit - sentToday);
  }

  const PAUSE_CHECK_EVERY = 8;
  let usageSuccesses = 0;
  const campaignId = campaign.id;

  async function bumpCampaign(
    data: Parameters<typeof prisma.campaign.update>[0]["data"],
  ) {
    await prisma.campaign.update({ where: { id: campaignId }, data });
  }

  for (let index = 0; index < recipients.length; index++) {
    const recipient = recipients[index]!;

    if (remainingToday !== null && remainingToday <= 0) {
      await prisma.campaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: "skipped",
          skipReason: `Provider daily limit reached (${dailyLimit}/day)`,
        },
      });
      await bumpCampaign({
        skippedCount: { increment: 1 },
        processedCount: { increment: 1 },
        queuedCount: { decrement: 1 },
      });
      continue;
    }

    if (index % PAUSE_CHECK_EVERY === 0) {
      const latestCampaign = await prisma.campaign.findUnique({
        where: { id: campaign.id },
        select: { status: true },
      });
      if (!latestCampaign || ["paused", "cancelled"].includes(latestCampaign.status)) {
        await prisma.campaignRecipient.updateMany({
          where: {
            campaignId: campaign.id,
            organizationId: params.organizationId,
            status: "sending",
          },
          data: { status: "queued", sendingAt: null },
        });
        if (usageSuccesses > 0) {
          await incrementEmailUsage(params.organizationId, usageSuccesses);
        }
        return;
      }
    }

    if (recipient.contactId) {
      const contact = contactById.get(recipient.contactId);
      if (
        !contact ||
        contact.suppressed ||
        ["unsubscribed", "bounced", "cleaned", "complained", "suppressed"].includes(contact.status) ||
        contact.consentStatus === "opted_out"
      ) {
        await prisma.campaignRecipient.update({
          where: { id: recipient.id },
          data: {
            status: "skipped",
            skipReason: "Contact became ineligible before send",
          },
        });
        await bumpCampaign({
          skippedCount: { increment: 1 },
          processedCount: { increment: 1 },
          queuedCount: { decrement: 1 },
        });
        continue;
      }
    }

    if (remainingPlanEmails <= 0) {
      await prisma.campaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: "failed",
          lastError: "Email plan limit reached",
        },
      });
      await bumpCampaign({
        emailsFailed: { increment: 1 },
        processedCount: { increment: 1 },
        queuedCount: { decrement: 1 },
      });
      continue;
    }

    const waitMs = nextAllowedAt - Date.now();
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    const sendSlotStart = Date.now();

    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: "sending",
        sendingAt: new Date(),
        attempts: { increment: 1 },
      },
    });

    const personalization = (recipient.personalization ?? {}) as Record<string, string | null>;
    const unsubscribeUrl = `${appUrl()}/api/unsubscribe?token=${signUnsubscribeToken({
      organizationId: params.organizationId,
      contactId: recipient.contactId ?? "unknown",
      email: recipient.email,
    })}`;

    const rendered = renderMarketingEmail({
      html: campaign.htmlContent ?? "",
      context: personalization,
      unsubscribeUrl,
      mailingAddress: settings.mailingAddress,
      companyName: settings.companyName,
    });
    const tracked = injectEmailTracking({
      html: rendered,
      organizationId: params.organizationId,
      campaignId: campaign.id,
      recipientId: recipient.id,
      contactId: recipient.contactId,
      enabled: process.env.EMAIL_TRACKING_ENABLED !== "false",
    });
    if (tracked.links.length) {
      try {
        await ensureCampaignLinks({
          organizationId: params.organizationId,
          campaignId: campaign.id,
          links: tracked.links,
        });
      } catch (err) {
        // Never block SMTP send on tracking-link bookkeeping.
        log.warn({ err, recipientId: recipient.id }, "ensureCampaignLinks failed — continuing send");
      }
    }
    const html = tracked.html;

    const subject = personalizeTemplate(campaign.subject ?? "", personalization);
    const text = campaign.textContent
      ? personalizeTemplate(campaign.textContent, {
          ...personalization,
          unsubscribe_url: unsubscribeUrl,
        })
      : undefined;

    let result;
    try {
      result = await provider.send({
        to: {
          email: recipient.email,
          name:
            [personalization.first_name, personalization.last_name].filter(Boolean).join(" ") ||
            undefined,
        },
        from: {
          email: campaign.fromEmail ?? settings.fromEmail ?? "noreply@mailflow.local",
          name: campaign.fromName ?? settings.fromName ?? "MailFlow",
        },
        replyTo: campaign.replyToEmail
          ? { email: campaign.replyToEmail }
          : settings.replyToEmail
            ? { email: settings.replyToEmail }
            : undefined,
        subject,
        html,
        text,
        headers: buildListUnsubscribeHeaders(unsubscribeUrl),
        tags: {
          campaignId: campaign.id,
          recipientId: recipient.id,
          organizationId: params.organizationId,
        },
        idempotencyKey: recipient.idempotencyKey,
      });
    } catch (err) {
      result = {
        success: false as const,
        errorMessage: err instanceof Error ? err.message : "Send failed",
        retryable: true,
      };
    }

    nextAllowedAt = sendSlotStart + minIntervalMs;

    if (result.success) {
      await prisma.$transaction([
        prisma.campaignRecipient.update({
          where: { id: recipient.id },
          data: {
            status: "sent",
            providerMessageId: result.messageId,
            sentAt: new Date(),
            lastError: null,
          },
        }),
        prisma.campaign.update({
          where: { id: campaign.id },
          data: {
            emailsSent: { increment: 1 },
            processedCount: { increment: 1 },
            queuedCount: { decrement: 1 },
          },
        }),
      ]);
      if (remainingToday !== null) remainingToday -= 1;
      remainingPlanEmails -= 1;
      usageSuccesses += 1;

      void recordCampaignSentEvent({
        organizationId: params.organizationId,
        campaignId: campaign.id,
        recipientId: recipient.id,
        contactId: recipient.contactId,
      }).catch((err) => log.warn({ err, recipientId: recipient.id }, "Failed to record sent event"));

      void dispatchOutboundWebhookEvent({
        organizationId: params.organizationId,
        eventType: "campaign.sent",
        data: {
          campaignId: campaign.id,
          recipientId: recipient.id,
          contactId: recipient.contactId,
        },
      });

      // Development provider has no ESP delivery webhook — treat successful local
      // sends as delivered for analytics continuity.
      if (providerRecord.type === "development" || process.env.ANALYTICS_MARK_DEV_DELIVERED === "true") {
        void recordCampaignDeliveredEvent({
          organizationId: params.organizationId,
          campaignId: campaign.id,
          recipientId: recipient.id,
          contactId: recipient.contactId,
        }).catch((err) =>
          log.warn({ err, recipientId: recipient.id }, "Failed to record delivered event"),
        );
      }

      if (recipient.contactId) {
        void Promise.all([
          prisma.contact.update({
            where: { id: recipient.contactId },
            data: { lastActivityAt: new Date() },
          }),
          prisma.contactEvent.create({
            data: {
              organizationId: params.organizationId,
              contactId: recipient.contactId,
              type: "campaign_sent",
              title: "Campaign email sent",
              description: campaign.name,
              campaignId: campaign.id,
              metadata: { recipientId: recipient.id, messageId: result.messageId },
            },
          }),
        ]).catch((err) =>
          log.warn({ err, contactId: recipient.contactId }, "Failed to update contact activity"),
        );
      }
    } else {
      const authThrottled = result.errorCode === "SMTP_AUTH_THROTTLED";
      // Gmail login throttle: re-queue this recipient + pause so Resume can finish later.
      if (authThrottled) {
        log.warn(
          { campaignId: campaign.id, recipientId: recipient.id },
          "SMTP auth throttled — pausing remaining recipients for later retry",
        );
        await prisma.campaignRecipient.update({
          where: { id: recipient.id },
          data: {
            status: "queued",
            lastError: result.errorMessage ?? "Send failed",
            sendingAt: null,
            failedAt: null,
          },
        });
        await prisma.campaignRecipient.updateMany({
          where: {
            campaignId: campaign.id,
            organizationId: params.organizationId,
            status: "sending",
          },
          data: { status: "queued", sendingAt: null },
        });
        await prisma.campaign.update({
          where: { id: campaignId },
          data: { status: "paused", pausedAt: new Date() },
        });
        if (usageSuccesses > 0) {
          await incrementEmailUsage(params.organizationId, usageSuccesses);
        }
        return;
      }

      const nextAttempts = recipient.attempts + 1;
      const failedStatus = result.retryable && nextAttempts < 3 ? "queued" : "failed";
      await prisma.campaignRecipient.update({
        where: { id: recipient.id },
        data: {
          status: failedStatus,
          lastError: result.errorMessage ?? "Send failed",
          failedAt: failedStatus === "failed" ? new Date() : null,
        },
      });
      if (failedStatus === "queued") {
        retryableRecipientIds.push(recipient.id);
      } else {
        await bumpCampaign({
          emailsFailed: { increment: 1 },
          processedCount: { increment: 1 },
          queuedCount: { decrement: 1 },
        });
      }
    }
  }

  if (usageSuccesses > 0) {
    await incrementEmailUsage(params.organizationId, usageSuccesses);
  }

  if (retryableRecipientIds.length > 0) {
    const stillActive = await prisma.campaign.findUnique({ where: { id: campaign.id } });
    if (stillActive && !["paused", "cancelled"].includes(stillActive.status)) {
      await enqueueRecipientBatch({
        organizationId: params.organizationId,
        campaignId: campaign.id,
        recipientIds: retryableRecipientIds,
      });
    }
  }

  await finalizeCampaignIfDone(params.campaignId);
}

async function finalizeCampaignIfDone(campaignId: string) {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign || ["paused", "cancelled"].includes(campaign.status)) return;

  const remaining = await prisma.campaignRecipient.count({
    where: {
      campaignId,
      status: { in: ["queued", "sending"] },
    },
  });

  if (remaining > 0) return;

  await prisma.campaign.update({
    where: { id: campaignId },
    data: {
      status: campaign.emailsFailed > 0 && campaign.emailsSent === 0 ? "failed" : "sent",
      sendCompletedAt: new Date(),
      sentAt: new Date(),
    },
  });

  await prisma.activity.create({
    data: {
      organizationId: campaign.organizationId,
      type: "campaign.sent",
      title: "Campaign finished sending",
      description: campaign.name,
      metadata: {
        campaignId,
        sent: campaign.emailsSent,
        failed: campaign.emailsFailed,
      },
    },
  });
}
