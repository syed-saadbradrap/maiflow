import type { EmailTrackingEventType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hashIpAddress } from "@/lib/crypto/secrets";
import { linkFingerprint } from "@/lib/email/tracking";

const TRANSPARENT_GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);

export function openPixelResponse() {
  return new Response(TRANSPARENT_GIF, {
    status: 200,
    headers: {
      "content-type": "image/gif",
      "cache-control": "no-store, no-cache, must-revalidate, private",
      pragma: "no-cache",
    },
  });
}

export async function ensureCampaignLinks(params: {
  organizationId: string;
  campaignId: string;
  links: Array<{ id: string; url: string }>;
}) {
  // Upsert by (campaignId, url) only. Do NOT reuse the URL fingerprint as the
  // primary key — fingerprints collide across campaigns and crash create with P2002.
  for (const link of params.links) {
    await prisma.campaignLink.upsert({
      where: {
        campaignId_url: { campaignId: params.campaignId, url: link.url },
      },
      create: {
        organizationId: params.organizationId,
        campaignId: params.campaignId,
        url: link.url,
      },
      update: {},
    });
  }
}

async function recordEvent(params: {
  organizationId: string;
  campaignId?: string | null;
  recipientId?: string | null;
  contactId?: string | null;
  type: EmailTrackingEventType;
  url?: string | null;
  linkId?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
  isUnique?: boolean;
  metadata?: Record<string, unknown>;
}) {
  return prisma.emailTrackingEvent.create({
    data: {
      organizationId: params.organizationId,
      campaignId: params.campaignId || null,
      recipientId: params.recipientId || null,
      contactId: params.contactId || null,
      type: params.type,
      url: params.url || null,
      linkId: params.linkId || null,
      userAgent: params.userAgent || null,
      ipHash: hashIpAddress(params.ipAddress),
      isUnique: Boolean(params.isUnique),
      metadata: (params.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}

export async function recordCampaignSentEvent(params: {
  organizationId: string;
  campaignId: string;
  recipientId: string;
  contactId?: string | null;
}) {
  await recordEvent({
    ...params,
    type: "sent",
  });
}

export async function recordCampaignDeliveredEvent(params: {
  organizationId: string;
  campaignId: string;
  recipientId: string;
  contactId?: string | null;
}) {
  await prisma.campaignRecipient.update({
    where: { id: params.recipientId },
    data: {
      status: "delivered",
      deliveredAt: new Date(),
    },
  });
  await prisma.campaign.update({
    where: { id: params.campaignId },
    data: { emailsDelivered: { increment: 1 } },
  });
  await recordEvent({ ...params, type: "delivered" });
}

export async function recordOpenEvent(params: {
  organizationId: string;
  campaignId: string;
  recipientId: string;
  contactId?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}) {
  const recipient = await prisma.campaignRecipient.findFirst({
    where: {
      id: params.recipientId,
      organizationId: params.organizationId,
      campaignId: params.campaignId,
    },
  });
  if (!recipient) return { recorded: false };

  const priorUnique = await prisma.emailTrackingEvent.findFirst({
    where: {
      organizationId: params.organizationId,
      campaignId: params.campaignId,
      recipientId: params.recipientId,
      type: "open",
      isUnique: true,
    },
    select: { id: true },
  });
  const isUnique = !priorUnique;

  await recordEvent({
    ...params,
    type: "open",
    isUnique,
  });

  await prisma.campaignRecipient.update({
    where: { id: recipient.id },
    data: {
      openCount: { increment: 1 },
      openedAt: recipient.openedAt ?? new Date(),
    },
  });
  await prisma.campaign.update({
    where: { id: params.campaignId },
    data: {
      emailsOpened: { increment: 1 },
      uniqueOpens: isUnique ? { increment: 1 } : undefined,
    },
  });

  if (params.contactId) {
    const campaignMeta = await prisma.campaign.findUnique({
      where: { id: params.campaignId },
      select: { name: true },
    });
    await prisma.contactEvent.create({
      data: {
        organizationId: params.organizationId,
        contactId: params.contactId,
        campaignId: params.campaignId,
        type: "email_opened",
        title: campaignMeta?.name ? `Opened: ${campaignMeta.name}` : "Email opened",
        description: isUnique ? "First open tracked" : "Opened again",
        metadata: {
          recipientId: params.recipientId,
          isUnique,
          openCount: (recipient.openCount ?? 0) + 1,
        },
      },
    });
    await prisma.contact.update({
      where: { id: params.contactId },
      data: { lastActivityAt: new Date() },
    });
  }

  return { recorded: true, isUnique };
}

export async function recordClickEvent(params: {
  organizationId: string;
  campaignId: string;
  recipientId: string;
  contactId?: string | null;
  url: string;
  linkId?: string | null;
  userAgent?: string | null;
  ipAddress?: string | null;
}) {
  const recipient = await prisma.campaignRecipient.findFirst({
    where: {
      id: params.recipientId,
      organizationId: params.organizationId,
      campaignId: params.campaignId,
    },
  });
  if (!recipient) return { recorded: false, redirectUrl: params.url };

  const linkId = params.linkId || linkFingerprint(params.url);
  const link = await prisma.campaignLink.upsert({
    where: {
      campaignId_url: { campaignId: params.campaignId, url: params.url },
    },
    create: {
      organizationId: params.organizationId,
      campaignId: params.campaignId,
      url: params.url,
    },
    update: {},
  });

  const priorUnique = await prisma.emailTrackingEvent.findFirst({
    where: {
      organizationId: params.organizationId,
      campaignId: params.campaignId,
      recipientId: params.recipientId,
      type: "click",
      linkId: link.id,
      isUnique: true,
    },
    select: { id: true },
  });
  const isUnique = !priorUnique;

  await recordEvent({
    organizationId: params.organizationId,
    campaignId: params.campaignId,
    recipientId: params.recipientId,
    contactId: params.contactId,
    type: "click",
    url: params.url,
    linkId: link.id,
    userAgent: params.userAgent,
    ipAddress: params.ipAddress,
    isUnique,
  });

  await prisma.campaignRecipient.update({
    where: { id: recipient.id },
    data: {
      clickCount: { increment: 1 },
      clickedAt: recipient.clickedAt ?? new Date(),
    },
  });
  await prisma.campaign.update({
    where: { id: params.campaignId },
    data: {
      emailsClicked: { increment: 1 },
      uniqueClicks: isUnique ? { increment: 1 } : undefined,
    },
  });
  await prisma.campaignLink.update({
    where: { id: link.id },
    data: {
      totalClicks: { increment: 1 },
      uniqueClicks: isUnique ? { increment: 1 } : undefined,
    },
  });

  if (params.contactId) {
    const campaignMeta = await prisma.campaign.findUnique({
      where: { id: params.campaignId },
      select: { name: true },
    });
    const host = safeHost(params.url);
    await prisma.contactEvent.create({
      data: {
        organizationId: params.organizationId,
        contactId: params.contactId,
        campaignId: params.campaignId,
        type: "link_clicked",
        title: campaignMeta?.name ? `Clicked: ${campaignMeta.name}` : "Link clicked",
        description: host ? `Opened link on ${host}` : "Click tracked via redirect",
        metadata: {
          recipientId: params.recipientId,
          linkId: link.id,
          host,
          isUnique,
          clickCount: (recipient.clickCount ?? 0) + 1,
        },
      },
    });
    await prisma.contact.update({
      where: { id: params.contactId },
      data: { lastActivityAt: new Date() },
    });
  }

  const { dispatchOutboundWebhookEvent } = await import("@/server/services/outbound-webhooks");
  void dispatchOutboundWebhookEvent({
    organizationId: params.organizationId,
    eventType: "email.clicked",
    data: {
      campaignId: params.campaignId,
      recipientId: params.recipientId,
      contactId: params.contactId,
      linkId: link.id,
      isUnique,
    },
  });

  return { recorded: true, isUnique, redirectUrl: params.url, linkId };
}

export async function recordBounceEvent(params: {
  organizationId: string;
  campaignId: string;
  recipientId: string;
  contactId?: string | null;
  bounceType: "hard" | "soft";
}) {
  const type = params.bounceType === "hard" ? "hard_bounce" : "soft_bounce";
  await prisma.campaignRecipient.update({
    where: { id: params.recipientId },
    data: {
      status: "bounced",
      bounceType: params.bounceType,
      failedAt: new Date(),
    },
  });
  await prisma.campaign.update({
    where: { id: params.campaignId },
    data: {
      emailsBounced: { increment: 1 },
      emailsHardBounced: params.bounceType === "hard" ? { increment: 1 } : undefined,
      emailsSoftBounced: params.bounceType === "soft" ? { increment: 1 } : undefined,
    },
  });

  if (params.contactId && params.bounceType === "hard") {
    await prisma.contact.updateMany({
      where: { id: params.contactId, organizationId: params.organizationId },
      data: {
        status: "bounced",
        suppressed: true,
        bouncedAt: new Date(),
      },
    });
  }

  await recordEvent({
    organizationId: params.organizationId,
    campaignId: params.campaignId,
    recipientId: params.recipientId,
    contactId: params.contactId,
    type,
    isUnique: true,
  });

  const { dispatchOutboundWebhookEvent } = await import("@/server/services/outbound-webhooks");
  void dispatchOutboundWebhookEvent({
    organizationId: params.organizationId,
    eventType: "email.bounced",
    data: {
      campaignId: params.campaignId,
      recipientId: params.recipientId,
      contactId: params.contactId,
      bounceType: params.bounceType,
    },
  });
}

export async function recordComplaintEvent(params: {
  organizationId: string;
  campaignId: string;
  recipientId: string;
  contactId?: string | null;
}) {
  await prisma.campaignRecipient.update({
    where: { id: params.recipientId },
    data: {
      status: "failed",
      lastError: "complaint",
      failedAt: new Date(),
    },
  });
  await prisma.campaign.update({
    where: { id: params.campaignId },
    data: {
      emailsComplained: { increment: 1 },
    },
  });

  if (params.contactId) {
    await prisma.contact.updateMany({
      where: { id: params.contactId, organizationId: params.organizationId },
      data: {
        status: "complained",
        suppressed: true,
        complainedAt: new Date(),
        consentStatus: "opted_out",
      },
    });
  }

  await recordEvent({
    organizationId: params.organizationId,
    campaignId: params.campaignId,
    recipientId: params.recipientId,
    contactId: params.contactId,
    type: "complaint",
    isUnique: true,
  });

  const { dispatchOutboundWebhookEvent } = await import("@/server/services/outbound-webhooks");
  void dispatchOutboundWebhookEvent({
    organizationId: params.organizationId,
    eventType: "email.complained",
    data: {
      campaignId: params.campaignId,
      recipientId: params.recipientId,
      contactId: params.contactId,
    },
  });
}

function safeHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}
