import type { CampaignStatus, Prisma } from "@prisma/client";
import { Prisma as PrismaNS } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";
import type { AudienceConfig, CampaignInput } from "@/lib/validations/campaigns";
import { estimateCampaignAudience } from "@/server/services/campaign-audience";
import {
  assertProviderDailyCapacity,
  resolveProviderForSend,
} from "@/server/services/email-providers";
import { enqueueCampaignDispatch, enqueueScheduledCampaign } from "@/server/services/campaign-queue";
import { createEmailProvider } from "@/lib/email/providers";
import { personalizeTemplate } from "@/lib/email/personalize";

const editableStatuses: CampaignStatus[] = ["draft", "scheduled", "paused", "failed"];

async function assertBrandInWorkspace(organizationId: string, brandId: string | null | undefined) {
  if (!brandId) return;
  const brand = await prisma.brand.findFirst({
    where: { id: brandId, organizationId },
    select: { id: true },
  });
  if (!brand) throw new ValidationError("Brand not found in this workspace");
}

async function assertProviderInWorkspace(
  organizationId: string,
  providerConfigId: string | null | undefined,
) {
  if (!providerConfigId) return;
  const provider = await prisma.emailProviderConfig.findFirst({
    where: { id: providerConfigId, organizationId },
    select: { id: true },
  });
  if (!provider) throw new ValidationError("Email provider not found in this workspace");
}

export async function listCampaigns(organizationId: string) {
  // Never select htmlContent / textContent / editorJson here — large visual
  // campaigns stall the /campaigns RSC stream and leave the list on a skeleton.
  return prisma.campaign.findMany({
    where: { organizationId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      subject: true,
      status: true,
      recipientCount: true,
      emailsSent: true,
      createdAt: true,
      updatedAt: true,
      scheduledAt: true,
      audienceConfig: true,
      providerConfig: { select: { id: true, name: true, type: true } },
    },
  });
}

export async function getCampaign(organizationId: string, campaignId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, organizationId },
    include: {
      providerConfig: { select: { id: true, name: true, type: true } },
      recipients: {
        take: 25,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          email: true,
          status: true,
          skipReason: true,
          attempts: true,
          lastError: true,
          sentAt: true,
          openedAt: true,
          openCount: true,
          clickedAt: true,
          clickCount: true,
        },
      },
    },
  });
  if (!campaign) throw new NotFoundError("Campaign not found");
  return campaign;
}

export async function createCampaign(params: {
  organizationId: string;
  userId: string;
  input: CampaignInput;
}) {
  const { assertWithinCampaignLimit } = await import("@/server/services/entitlements");
  const { incrementCampaignUsage } = await import("@/server/services/usage");
  await assertWithinCampaignLimit(params.organizationId);
  await assertBrandInWorkspace(params.organizationId, params.input.brandId);
  await assertProviderInWorkspace(params.organizationId, params.input.providerConfigId);

  // Always seed a visual document so Design opens with editable blocks.
  const { importHtmlToDocument } = await import("@/lib/email-designer/html-import");
  const seededDocument =
    params.input.editorJson === undefined || params.input.editorJson === null
      ? importHtmlToDocument(params.input.htmlContent || "")
      : null;

  const campaign = await prisma.campaign.create({
    data: {
      organizationId: params.organizationId,
      createdById: params.userId,
      name: params.input.name,
      subject: params.input.subject,
      previewText: params.input.previewText || null,
      fromName: params.input.fromName,
      fromEmail: params.input.fromEmail,
      replyToEmail: params.input.replyToEmail || null,
      htmlContent: params.input.htmlContent,
      textContent: params.input.textContent || null,
      editorJson:
        params.input.editorJson === undefined || params.input.editorJson === null
          ? (seededDocument as Prisma.InputJsonValue)
          : (params.input.editorJson as Prisma.InputJsonValue),
      templateId: params.input.templateId || null,
      audienceConfig: params.input.audienceConfig as Prisma.InputJsonValue,
      timezone: params.input.timezone,
      scheduledAt: params.input.scheduledAt ? new Date(params.input.scheduledAt) : null,
      status: params.input.scheduledAt ? "scheduled" : "draft",
      providerConfigId: params.input.providerConfigId || null,
      brandId: params.input.brandId || null,
    },
  });

  await incrementCampaignUsage(params.organizationId);

  await writeAuditLog({
    action: "campaign.created",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: campaign.id,
    metadata: { name: campaign.name },
  });

  return campaign;
}

export async function updateCampaign(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
  input: Partial<CampaignInput>;
}) {
  const existing = await getCampaign(params.organizationId, params.campaignId);
  if (!editableStatuses.includes(existing.status) && existing.status !== "draft") {
    throw new ValidationError(`Campaign cannot be edited while status is ${existing.status}`);
  }

  if (params.input.brandId !== undefined) {
    await assertBrandInWorkspace(params.organizationId, params.input.brandId);
  }
  if (params.input.providerConfigId !== undefined) {
    await assertProviderInWorkspace(params.organizationId, params.input.providerConfigId);
  }

  const campaign = await prisma.campaign.update({
    where: { id: params.campaignId },
    data: {
      name: params.input.name,
      subject: params.input.subject,
      previewText: params.input.previewText === undefined ? undefined : params.input.previewText || null,
      fromName: params.input.fromName,
      fromEmail: params.input.fromEmail,
      replyToEmail:
        params.input.replyToEmail === undefined ? undefined : params.input.replyToEmail || null,
      htmlContent: params.input.htmlContent,
      textContent:
        params.input.textContent === undefined ? undefined : params.input.textContent || null,
      editorJson:
        params.input.editorJson === undefined
          ? undefined
          : params.input.editorJson === null
            ? PrismaNS.JsonNull
            : (params.input.editorJson as Prisma.InputJsonValue),
      templateId: params.input.templateId === undefined ? undefined : params.input.templateId || null,
      audienceConfig:
        params.input.audienceConfig === undefined
          ? undefined
          : (params.input.audienceConfig as Prisma.InputJsonValue),
      timezone: params.input.timezone,
      scheduledAt:
        params.input.scheduledAt === undefined
          ? undefined
          : params.input.scheduledAt
            ? new Date(params.input.scheduledAt)
            : null,
      providerConfigId:
        params.input.providerConfigId === undefined
          ? undefined
          : params.input.providerConfigId || null,
      brandId:
        params.input.brandId === undefined ? undefined : params.input.brandId || null,
      ...(params.input.scheduledAt !== undefined
        ? {
            status: (params.input.scheduledAt ? "scheduled" : "draft") as CampaignStatus,
          }
        : {}),
    },
  });

  await writeAuditLog({
    action: "campaign.updated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: campaign.id,
  });

  return campaign;
}

export async function duplicateCampaign(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
}) {
  const existing = await getCampaign(params.organizationId, params.campaignId);
  const copy = await prisma.campaign.create({
    data: {
      organizationId: params.organizationId,
      createdById: params.userId,
      name: `${existing.name} (Copy)`,
      subject: existing.subject,
      previewText: existing.previewText,
      fromName: existing.fromName,
      fromEmail: existing.fromEmail,
      replyToEmail: existing.replyToEmail,
      htmlContent: existing.htmlContent,
      textContent: existing.textContent,
      editorJson: existing.editorJson === null ? PrismaNS.JsonNull : (existing.editorJson as Prisma.InputJsonValue),
      templateId: existing.templateId,
      audienceConfig: existing.audienceConfig as Prisma.InputJsonValue,
      timezone: existing.timezone,
      status: "draft",
      providerConfigId: existing.providerConfigId,
      brandId: existing.brandId,
    },
  });

  await writeAuditLog({
    action: "campaign.duplicated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: copy.id,
    metadata: { sourceCampaignId: existing.id },
  });

  return copy;
}

export async function deleteCampaign(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
}) {
  const existing = await getCampaign(params.organizationId, params.campaignId);
  if (["sending", "queued"].includes(existing.status)) {
    throw new ValidationError("Cancel the campaign before deleting it");
  }

  await prisma.campaign.delete({ where: { id: params.campaignId } });
  await writeAuditLog({
    action: "campaign.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: params.campaignId,
  });
}

export async function previewCampaignAudience(params: {
  organizationId: string;
  campaignId?: string;
  audienceConfig: AudienceConfig;
}) {
  return estimateCampaignAudience(params.organizationId, params.audienceConfig);
}

export async function scheduleCampaign(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
  scheduledAt: string;
  timezone: string;
}) {
  const existing = await getCampaign(params.organizationId, params.campaignId);
  if (!["draft", "scheduled", "paused", "failed"].includes(existing.status)) {
    throw new ValidationError("Only draft/scheduled campaigns can be scheduled");
  }

  const when = new Date(params.scheduledAt);
  if (when.getTime() <= Date.now()) {
    throw new ValidationError("Schedule time must be in the future");
  }

  validateCampaignReady(existing);

  const settings = await prisma.organizationSettings.findUnique({
    where: { organizationId: params.organizationId },
  });
  if (!settings?.mailingAddress) {
    throw new ValidationError("Add a mailing address in settings before scheduling campaigns");
  }

  const audienceConfig = (existing.audienceConfig ?? {
    listIds: [],
    segmentIds: [],
    tagIds: [],
    excludeListIds: [],
    includeAllSubscribed: false,
  }) as AudienceConfig;
  const estimate = await estimateCampaignAudience(params.organizationId, audienceConfig);
  if (estimate.eligibleCount === 0) {
    throw new ValidationError("No eligible recipients for this campaign");
  }

  const provider = await resolveProviderForSend({
    organizationId: params.organizationId,
    providerConfigId: existing.providerConfigId,
  });
  await assertProviderDailyCapacity({
    organizationId: params.organizationId,
    providerConfigId: provider.id,
    dailyLimit: provider.dailyLimit,
    requestedCount: estimate.eligibleCount,
  });

  const previousStatus = existing.status;
  const previousScheduledAt = existing.scheduledAt;

  const campaign = await prisma.campaign.update({
    where: { id: params.campaignId },
    data: {
      status: "scheduled",
      scheduledAt: when,
      timezone: params.timezone,
      cancelledAt: null,
    },
  });

  try {
    await enqueueScheduledCampaign({
      organizationId: params.organizationId,
      campaignId: campaign.id,
      runAt: when,
    });
  } catch (error) {
    // Roll back so the UI does not show "scheduled" when nothing will fire.
    await prisma.campaign.update({
      where: { id: params.campaignId },
      data: {
        status: previousStatus,
        scheduledAt: previousScheduledAt,
      },
    });
    throw error;
  }

  await writeAuditLog({
    action: "campaign.scheduled",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: campaign.id,
    metadata: { scheduledAt: when.toISOString() },
  });

  return campaign;
}

export async function cancelSchedule(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
}) {
  const existing = await getCampaign(params.organizationId, params.campaignId);
  if (existing.status !== "scheduled") {
    throw new ValidationError("Campaign is not scheduled");
  }

  const previousScheduledAt = existing.scheduledAt;
  const campaign = await prisma.campaign.update({
    where: { id: params.campaignId },
    data: {
      status: "draft",
      scheduledAt: null,
    },
  });

  const { removeScheduledCampaignJob } = await import("@/server/services/campaign-queue");
  await removeScheduledCampaignJob(params.campaignId, previousScheduledAt);

  await writeAuditLog({
    action: "campaign.schedule_cancelled",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: campaign.id,
  });

  return campaign;
}

export async function confirmAndSendCampaign(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
  providerConfigId?: string | null;
}) {
  const existing = await getCampaign(params.organizationId, params.campaignId);
  if (!["draft", "scheduled", "paused", "failed"].includes(existing.status)) {
    throw new ValidationError(`Cannot send campaign in status ${existing.status}`);
  }

  validateCampaignReady(existing);

  const settings = await prisma.organizationSettings.findUnique({
    where: { organizationId: params.organizationId },
  });
  if (!settings?.mailingAddress) {
    throw new ValidationError("Add a mailing address in settings before sending campaigns");
  }

  const provider = await resolveProviderForSend({
    organizationId: params.organizationId,
    providerConfigId: params.providerConfigId || existing.providerConfigId,
  });

  const audienceConfig = (existing.audienceConfig ?? {
    listIds: [],
    segmentIds: [],
    tagIds: [],
    excludeListIds: [],
    includeAllSubscribed: false,
  }) as AudienceConfig;

  const estimate = await estimateCampaignAudience(params.organizationId, audienceConfig);
  if (estimate.eligibleCount === 0) {
    throw new ValidationError("No eligible recipients for this campaign");
  }

  await assertProviderDailyCapacity({
    organizationId: params.organizationId,
    providerConfigId: provider.id,
    dailyLimit: provider.dailyLimit,
    requestedCount: estimate.eligibleCount,
  });

  // Atomic transition prevents duplicate sends
  const claimed = await prisma.campaign.updateMany({
    where: {
      id: params.campaignId,
      organizationId: params.organizationId,
      status: { in: ["draft", "scheduled", "paused", "failed"] },
    },
    data: {
      status: "queued",
      providerConfigId: provider.id,
      confirmedAt: new Date(),
      confirmedById: params.userId,
      sendGeneration: { increment: 1 },
      recipientCount: estimate.eligibleCount,
      queuedCount: 0,
      processedCount: 0,
      emailsSent: 0,
      emailsFailed: 0,
      skippedCount: 0,
      sendStartedAt: null,
      sendCompletedAt: null,
      pausedAt: null,
      cancelledAt: null,
    },
  });

  if (claimed.count === 0) {
    throw new ValidationError("Campaign send already started");
  }

  // Drop any prior recipient rows so a restarted campaign cannot double-send.
  await prisma.campaignRecipient.deleteMany({
    where: { campaignId: params.campaignId, organizationId: params.organizationId },
  });

  await enqueueCampaignDispatch({
    organizationId: params.organizationId,
    campaignId: params.campaignId,
  });

  await prisma.activity.create({
    data: {
      organizationId: params.organizationId,
      type: "campaign.queued",
      title: "Campaign queued for sending",
      description: existing.name,
      metadata: { campaignId: params.campaignId, recipients: estimate.eligibleCount },
    },
  });

  await writeAuditLog({
    action: "campaign.send_confirmed",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: params.campaignId,
    metadata: { recipients: estimate.eligibleCount, providerId: provider.id },
  });

  return getCampaign(params.organizationId, params.campaignId);
}

export async function pauseCampaign(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
}) {
  const claimed = await prisma.campaign.updateMany({
    where: {
      id: params.campaignId,
      organizationId: params.organizationId,
      status: { in: ["queued", "sending"] },
    },
    data: {
      status: "paused",
      pausedAt: new Date(),
    },
  });
  if (claimed.count === 0) {
    throw new ValidationError("Only queued/sending campaigns can be paused");
  }

  // Return in-flight recipients to queued so resume can re-enqueue them.
  await prisma.campaignRecipient.updateMany({
    where: {
      campaignId: params.campaignId,
      organizationId: params.organizationId,
      status: "sending",
    },
    data: {
      status: "queued",
      sendingAt: null,
    },
  });

  await writeAuditLog({
    action: "campaign.paused",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: params.campaignId,
  });

  return getCampaign(params.organizationId, params.campaignId);
}

export async function resumeCampaign(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
}) {
  const existing = await getCampaign(params.organizationId, params.campaignId);
  // Allow recovery of a stuck send (worker crashed before any successful SMTP).
  const stuckSending =
    existing.status === "sending" &&
    existing.emailsSent === 0 &&
    existing.processedCount === 0;
  if (existing.status !== "paused" && !stuckSending) {
    throw new ValidationError("Only paused or stuck campaigns can be resumed");
  }

  const claimed = await prisma.campaign.updateMany({
    where: {
      id: params.campaignId,
      organizationId: params.organizationId,
      status: stuckSending ? "sending" : "paused",
      ...(stuckSending ? { emailsSent: 0, processedCount: 0 } : {}),
    },
    data: {
      status: "queued",
      pausedAt: null,
    },
  });
  if (claimed.count === 0) {
    throw new ValidationError("Only paused or stuck campaigns can be resumed");
  }

  await prisma.campaignRecipient.updateMany({
    where: {
      campaignId: params.campaignId,
      organizationId: params.organizationId,
      status: "sending",
    },
    data: { status: "queued", sendingAt: null },
  });

  await enqueueCampaignDispatch({
    organizationId: params.organizationId,
    campaignId: params.campaignId,
    resume: true,
  });

  await writeAuditLog({
    action: "campaign.resumed",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: params.campaignId,
  });

  return getCampaign(params.organizationId, params.campaignId);
}

export async function retryFailedCampaignRecipients(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
}) {
  const existing = await getCampaign(params.organizationId, params.campaignId);
  if (!["sent", "failed", "paused"].includes(existing.status)) {
    throw new ValidationError(
      "Retry failed is only available after a campaign has finished, failed, or been paused",
    );
  }

  const failed = await prisma.campaignRecipient.findMany({
    where: {
      campaignId: params.campaignId,
      organizationId: params.organizationId,
      status: "failed",
    },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  if (failed.length === 0) {
    throw new ValidationError("No failed recipients to retry");
  }

  const settings = await prisma.organizationSettings.findUnique({
    where: { organizationId: params.organizationId },
  });
  const batchSize = settings?.campaignBatchSize ?? 100;

  await prisma.campaignRecipient.updateMany({
    where: {
      id: { in: failed.map((row) => row.id) },
      organizationId: params.organizationId,
      campaignId: params.campaignId,
    },
    data: {
      status: "queued",
      lastError: null,
      failedAt: null,
      sendingAt: null,
      attempts: 0,
    },
  });

  const [queuedCount, emailsSent, emailsFailed, skippedCount, processedCount] = await Promise.all([
    prisma.campaignRecipient.count({
      where: { campaignId: params.campaignId, status: "queued" },
    }),
    prisma.campaignRecipient.count({
      where: { campaignId: params.campaignId, status: "sent" },
    }),
    prisma.campaignRecipient.count({
      where: { campaignId: params.campaignId, status: "failed" },
    }),
    prisma.campaignRecipient.count({
      where: { campaignId: params.campaignId, status: "skipped" },
    }),
    prisma.campaignRecipient.count({
      where: {
        campaignId: params.campaignId,
        status: { in: ["sent", "failed", "skipped", "cancelled"] },
      },
    }),
  ]);

  await prisma.campaign.update({
    where: { id: params.campaignId },
    data: {
      status: "sending",
      queuedCount,
      emailsSent,
      emailsFailed,
      skippedCount,
      processedCount,
      sendCompletedAt: null,
      pausedAt: null,
      sendStartedAt: existing.sendStartedAt ?? new Date(),
    },
  });

  const { enqueueRecipientBatch } = await import("@/server/services/campaign-queue");
  for (let i = 0; i < failed.length; i += batchSize) {
    const recipientIds = failed.slice(i, i + batchSize).map((row) => row.id);
    await enqueueRecipientBatch({
      organizationId: params.organizationId,
      campaignId: params.campaignId,
      recipientIds,
    });
  }

  await writeAuditLog({
    action: "campaign.retry_failed",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: params.campaignId,
    metadata: { retried: failed.length },
  });

  return getCampaign(params.organizationId, params.campaignId);
}

export async function cancelCampaign(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
}) {
  const claimed = await prisma.campaign.updateMany({
    where: {
      id: params.campaignId,
      organizationId: params.organizationId,
      status: { in: ["queued", "sending", "paused", "scheduled"] },
    },
    data: {
      status: "cancelled",
      cancelledAt: new Date(),
    },
  });
  if (claimed.count === 0) {
    throw new ValidationError("Campaign cannot be cancelled in its current status");
  }

  await prisma.campaignRecipient.updateMany({
    where: {
      campaignId: params.campaignId,
      organizationId: params.organizationId,
      status: { in: ["queued", "sending"] },
    },
    data: {
      status: "cancelled",
      skipReason: "Campaign cancelled",
    },
  });

  await writeAuditLog({
    action: "campaign.cancelled",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: params.campaignId,
  });

  return getCampaign(params.organizationId, params.campaignId);
}

export async function getCampaignProgress(organizationId: string, campaignId: string) {
  const campaign = await getCampaign(organizationId, campaignId);
  const remaining = Math.max(campaign.recipientCount - campaign.processedCount - campaign.skippedCount, 0);
  const progress =
    campaign.recipientCount > 0
      ? Math.min(
          100,
          Math.round(((campaign.processedCount + campaign.skippedCount) / campaign.recipientCount) * 100),
        )
      : 0;

  const elapsedMs =
    campaign.sendStartedAt && (campaign.sendCompletedAt || campaign.status === "sending")
      ? (campaign.sendCompletedAt ?? new Date()).getTime() - campaign.sendStartedAt.getTime()
      : 0;
  const speed =
    elapsedMs > 0 ? Number(((campaign.emailsSent / elapsedMs) * 1000).toFixed(2)) : 0;

  const deliveredBase = campaign.emailsDelivered || campaign.emailsSent;
  const uniqueOpenRate =
    deliveredBase > 0 ? Number(((campaign.uniqueOpens / deliveredBase) * 100).toFixed(1)) : 0;
  const uniqueClickRate =
    deliveredBase > 0 ? Number(((campaign.uniqueClicks / deliveredBase) * 100).toFixed(1)) : 0;

  return {
    campaignId: campaign.id,
    status: campaign.status,
    recipientCount: campaign.recipientCount,
    processedCount: campaign.processedCount,
    remaining,
    emailsSent: campaign.emailsSent,
    emailsFailed: campaign.emailsFailed,
    skippedCount: campaign.skippedCount,
    uniqueOpens: campaign.uniqueOpens,
    uniqueClicks: campaign.uniqueClicks,
    emailsOpened: campaign.emailsOpened,
    emailsClicked: campaign.emailsClicked,
    uniqueOpenRate,
    uniqueClickRate,
    progress,
    sendingSpeedPerSecond: speed,
    sendStartedAt: campaign.sendStartedAt,
    sendCompletedAt: campaign.sendCompletedAt,
  };
}

function validateCampaignReady(campaign: {
  subject: string | null;
  htmlContent: string | null;
  fromEmail: string | null;
  fromName: string | null;
  audienceConfig: unknown;
}) {
  if (!campaign.subject?.trim()) throw new ValidationError("Subject is required");
  if (!campaign.htmlContent?.trim()) throw new ValidationError("Email content is required");
  if (!campaign.fromEmail?.trim() || !campaign.fromName?.trim()) {
    throw new ValidationError("Sender name and email are required");
  }
  if (!campaign.audienceConfig) {
    throw new ValidationError("Audience selection is required");
  }
}

export async function saveCampaignDesign(params: {
  organizationId: string;
  userId: string;
  campaignId: string;
  editorJson: unknown;
  htmlContent: string;
  textContent?: string | null;
  subject?: string | null;
  previewText?: string | null;
  templateId?: string | null;
}) {
  const existing = await getCampaign(params.organizationId, params.campaignId);
  if (!["draft", "scheduled", "paused", "failed"].includes(existing.status)) {
    throw new ValidationError(`Campaign design cannot be edited while status is ${existing.status}`);
  }

  const campaign = await prisma.campaign.update({
    where: { id: params.campaignId },
    data: {
      editorJson: params.editorJson as Prisma.InputJsonValue,
      htmlContent: params.htmlContent,
      textContent: params.textContent ?? null,
      subject: params.subject === undefined ? undefined : params.subject || existing.subject,
      previewText:
        params.previewText === undefined ? undefined : params.previewText || null,
      templateId: params.templateId === undefined ? undefined : params.templateId || null,
    },
  });

  await writeAuditLog({
    action: "campaign.design_saved",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "campaign",
    resourceId: campaign.id,
  });

  return campaign;
}

export async function sendTestEmail(params: {
  organizationId: string;
  toEmail: string;
  subject: string;
  htmlContent: string;
  fromName?: string | null;
  fromEmail?: string | null;
}) {
  const settings = await prisma.organizationSettings.findUnique({
    where: { organizationId: params.organizationId },
  });
  const provider = await resolveProviderForSend({ organizationId: params.organizationId });
  const allowLiveSending =
    process.env.ENABLE_EMAIL_SENDING === "true" || provider.type === "development";
  const client = createEmailProvider({
    organizationId: params.organizationId,
    type: provider.type,
    secretsEncrypted: provider.secretsEncrypted,
    allowLiveSending,
  });

  const html = personalizeTemplate(params.htmlContent, {
    first_name: "Test",
    last_name: "User",
    email: params.toEmail,
    company: settings?.companyName ?? "Acme",
    mailing_address: settings?.mailingAddress ?? "123 Main St",
    unsubscribe_url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/unsubscribe?token=test`,
  });

  const result = await client.send({
    to: { email: params.toEmail },
    from: {
      email: params.fromEmail || settings?.fromEmail || "noreply@mailflow.local",
      name: params.fromName || settings?.fromName || "MailFlow",
    },
    subject: `[Test] ${params.subject}`,
    html,
    tags: { purpose: "design-test" },
    idempotencyKey: `test-${params.organizationId}-${Date.now()}`,
  });

  if (!result.success) {
    throw new ValidationError(result.errorMessage || "Test email failed");
  }

  return result;
}
