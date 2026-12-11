import { prisma } from "@/lib/db/prisma";
import { rate } from "@/lib/utils/format";
import {
  dayLabel,
  eachDayKeys,
  resolveAnalyticsRange,
  type DateRange,
} from "@/lib/analytics/range";
import { NotFoundError } from "@/lib/errors";

function safeRate(n: number, d: number) {
  return rate(n, d);
}

export async function getWorkspaceAnalytics(
  organizationId: string,
  rangeInput?: { preset?: string | null; from?: string | null; to?: string | null },
) {
  const range = resolveAnalyticsRange(rangeInput ?? { preset: "30d" });
  const whereRange = { gte: range.from, lte: range.to };

  const [
    totalAudience,
    audienceAtStart,
    audienceCreated,
    campaignsSent,
    campaignAgg,
    events,
    contactsCreated,
    trackingByDay,
  ] = await Promise.all([
    prisma.contact.count({
      where: { organizationId, status: "subscribed", suppressed: false },
    }),
    prisma.contact.count({
      where: { organizationId, createdAt: { lt: range.from } },
    }),
    prisma.contact.count({
      where: { organizationId, createdAt: whereRange },
    }),
    prisma.campaign.count({
      where: {
        organizationId,
        status: { in: ["sent", "sending"] },
        OR: [{ sentAt: whereRange }, { sendCompletedAt: whereRange }],
      },
    }),
    prisma.campaign.aggregate({
      where: {
        organizationId,
        OR: [{ sentAt: whereRange }, { createdAt: whereRange }],
      },
      _sum: {
        queuedCount: true,
        emailsSent: true,
        emailsDelivered: true,
        emailsOpened: true,
        emailsClicked: true,
        uniqueOpens: true,
        uniqueClicks: true,
        emailsBounced: true,
        emailsSoftBounced: true,
        emailsHardBounced: true,
        emailsUnsubscribed: true,
        emailsComplained: true,
        emailsFailed: true,
      },
    }),
    prisma.emailTrackingEvent.groupBy({
      by: ["type"],
      where: { organizationId, createdAt: whereRange },
      _count: { _all: true },
    }),
    prisma.contact.findMany({
      where: { organizationId, createdAt: whereRange },
      select: { createdAt: true },
    }),
    prisma.emailTrackingEvent.findMany({
      where: {
        organizationId,
        createdAt: whereRange,
        type: { in: ["sent", "delivered", "open", "click"] },
      },
      select: { type: true, createdAt: true },
    }),
  ]);

  const sums = campaignAgg._sum;
  const delivered = sums.emailsDelivered ?? 0;
  const sent = sums.emailsSent ?? 0;
  const opens = sums.emailsOpened ?? 0;
  const clicks = sums.emailsClicked ?? 0;
  const bounced = sums.emailsBounced ?? 0;
  const unsubscribed = sums.emailsUnsubscribed ?? 0;

  const eventCounts = Object.fromEntries(
    events.map((item) => [item.type, item._count._all]),
  ) as Record<string, number>;

  const dayKeys = eachDayKeys(range.from, range.to);
  const audienceGrowth = dayKeys.map((key) => ({
    key,
    label: dayLabel(key),
    contacts: 0,
  }));
  for (const contact of contactsCreated) {
    const key = contact.createdAt.toISOString().slice(0, 10);
    const bucket = audienceGrowth.find((day) => day.key === key);
    if (bucket) bucket.contacts += 1;
  }

  const dailySending = dayKeys.map((key) => ({
    key,
    label: dayLabel(key),
    sent: 0,
    delivered: 0,
    opens: 0,
    clicks: 0,
  }));
  for (const event of trackingByDay) {
    const key = event.createdAt.toISOString().slice(0, 10);
    const bucket = dailySending.find((day) => day.key === key);
    if (!bucket) continue;
    if (event.type === "sent") bucket.sent += 1;
    if (event.type === "delivered") bucket.delivered += 1;
    if (event.type === "open") bucket.opens += 1;
    if (event.type === "click") bucket.clicks += 1;
  }

  const campaignPerformance = await prisma.campaign.findMany({
    where: {
      organizationId,
      OR: [{ sentAt: whereRange }, { sendCompletedAt: whereRange }, { createdAt: whereRange }],
      emailsSent: { gt: 0 },
    },
    orderBy: { emailsSent: "desc" },
    take: 12,
    select: {
      id: true,
      name: true,
      emailsSent: true,
      emailsDelivered: true,
      emailsOpened: true,
      emailsClicked: true,
      uniqueOpens: true,
      uniqueClicks: true,
      emailsBounced: true,
    },
  });

  return {
    range,
    cards: {
      totalAudience,
      audienceGrowth: audienceCreated,
      audienceGrowthPct: safeRate(audienceCreated, Math.max(audienceAtStart, 1)),
      campaignsSent,
      emailsDelivered: delivered,
      openRate: safeRate(opens, delivered || sent),
      clickRate: safeRate(clicks, delivered || sent),
      bounceRate: safeRate(bounced, sent),
      unsubscribeRate: safeRate(unsubscribed, delivered || sent),
    },
    totals: {
      queued: sums.queuedCount ?? eventCounts.queued ?? 0,
      sent,
      delivered,
      hardBounces: sums.emailsHardBounced ?? eventCounts.hard_bounce ?? 0,
      softBounces: sums.emailsSoftBounced ?? eventCounts.soft_bounce ?? 0,
      opens,
      uniqueOpens: sums.uniqueOpens ?? 0,
      clicks,
      uniqueClicks: sums.uniqueClicks ?? 0,
      unsubscribes: unsubscribed,
      complaints: sums.emailsComplained ?? eventCounts.complaint ?? 0,
      failed: sums.emailsFailed ?? 0,
    },
    charts: {
      audienceGrowth,
      dailySending,
      engagement: dailySending.map((day) => ({
        label: day.label,
        opens: day.opens,
        clicks: day.clicks,
      })),
      campaignPerformance: campaignPerformance.map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        sent: campaign.emailsSent,
        openRate: safeRate(campaign.emailsOpened, campaign.emailsDelivered || campaign.emailsSent),
        clickRate: safeRate(campaign.emailsClicked, campaign.emailsDelivered || campaign.emailsSent),
      })),
      subscribersOverTime: audienceGrowth.reduce<Array<{ label: string; total: number }>>(
        (acc, day, index) => {
          const previous = index === 0 ? audienceAtStart : acc[index - 1]!.total;
          acc.push({ label: day.label, total: previous + day.contacts });
          return acc;
        },
        [],
      ),
    },
    privacyNote:
      "Open rates include privacy-proxy and automated scanner activity. MailFlow never labels pixel opens as verified human opens.",
  };
}

export async function getCampaignReport(organizationId: string, campaignId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, organizationId },
  });
  if (!campaign) throw new NotFoundError("Campaign not found");

  const [links, recentEvents, recipientStats, openers, clickers] = await Promise.all([
    prisma.campaignLink.findMany({
      where: { organizationId, campaignId },
      orderBy: { totalClicks: "desc" },
    }),
    prisma.emailTrackingEvent.findMany({
      where: { organizationId, campaignId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.campaignRecipient.groupBy({
      by: ["status"],
      where: { organizationId, campaignId },
      _count: { _all: true },
    }),
    prisma.campaignRecipient.findMany({
      where: { organizationId, campaignId, openedAt: { not: null } },
      select: {
        id: true,
        email: true,
        contactId: true,
        openedAt: true,
        openCount: true,
        clickedAt: true,
        clickCount: true,
        sentAt: true,
      },
      orderBy: { openedAt: "desc" },
      take: 500,
    }),
    prisma.campaignRecipient.findMany({
      where: { organizationId, campaignId, clickedAt: { not: null } },
      select: {
        id: true,
        email: true,
        contactId: true,
        clickedAt: true,
        clickCount: true,
        sentAt: true,
      },
      orderBy: { clickedAt: "desc" },
      take: 500,
    }),
  ]);

  const eventRecipientIds = [
    ...new Set(
      recentEvents
        .map((event) => event.recipientId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const eventRecipients =
    eventRecipientIds.length > 0
      ? await prisma.campaignRecipient.findMany({
          where: { id: { in: eventRecipientIds }, organizationId },
          select: { id: true, email: true },
        })
      : [];
  const emailByRecipientId = new Map(eventRecipients.map((row) => [row.id, row.email]));

  const { parseUserAgent } = await import("@/lib/tracking/user-agent");
  const deviceCounts: Record<string, number> = {};
  const clientCounts: Record<string, number> = {};
  for (const event of recentEvents) {
    if (event.type !== "open" && event.type !== "click") continue;
    const parsed = parseUserAgent(event.userAgent);
    deviceCounts[parsed.device] = (deviceCounts[parsed.device] ?? 0) + 1;
    clientCounts[parsed.client] = (clientCounts[parsed.client] ?? 0) + 1;
  }

  const audienceConfig = (campaign.audienceConfig ?? {}) as Record<string, unknown>;
  const sentBase = campaign.emailsDelivered || campaign.emailsSent;
  const notOpened = Math.max(sentBase - campaign.uniqueOpens, 0);

  return {
    campaign: {
      id: campaign.id,
      name: campaign.name,
      subject: campaign.subject,
      fromName: campaign.fromName,
      fromEmail: campaign.fromEmail,
      status: campaign.status,
      sentAt: campaign.sentAt,
      audienceConfig,
      queued: campaign.queuedCount,
      sent: campaign.emailsSent,
      delivered: campaign.emailsDelivered,
      opens: campaign.emailsOpened,
      uniqueOpens: campaign.uniqueOpens,
      clicks: campaign.emailsClicked,
      uniqueClicks: campaign.uniqueClicks,
      bounces: campaign.emailsBounced,
      softBounces: campaign.emailsSoftBounced,
      hardBounces: campaign.emailsHardBounced,
      unsubscribes: campaign.emailsUnsubscribed,
      complaints: campaign.emailsComplained,
      openRate: safeRate(campaign.emailsOpened, campaign.emailsDelivered || campaign.emailsSent),
      clickRate: safeRate(campaign.emailsClicked, campaign.emailsDelivered || campaign.emailsSent),
      bounceRate: safeRate(campaign.emailsBounced, campaign.emailsSent),
    },
    links: links.map((link) => ({
      id: link.id,
      url: link.url,
      totalClicks: link.totalClicks,
      uniqueClicks: link.uniqueClicks,
    })),
    openers: openers.map((row) => ({
      ...row,
      minutesToOpen:
        row.sentAt && row.openedAt
          ? Math.max(0, Math.round((row.openedAt.getTime() - row.sentAt.getTime()) / 60000))
          : null,
    })),
    clickers: clickers.map((row) => ({
      ...row,
      minutesToClick:
        row.sentAt && row.clickedAt
          ? Math.max(0, Math.round((row.clickedAt.getTime() - row.sentAt.getTime()) / 60000))
          : null,
    })),
    funnel: {
      sent: sentBase,
      uniqueOpens: campaign.uniqueOpens,
      uniqueClicks: campaign.uniqueClicks,
      notOpened,
    },
    devices: Object.entries(deviceCounts)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count),
    clients: Object.entries(clientCounts)
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    recipientStats: Object.fromEntries(
      recipientStats.map((item) => [item.status, item._count._all]),
    ),
    recentEvents: recentEvents.map((event) => {
      const parsed = parseUserAgent(event.userAgent);
      return {
        id: event.id,
        type: event.type,
        isUnique: event.isUnique,
        url: event.url,
        createdAt: event.createdAt,
        email: event.recipientId ? emailByRecipientId.get(event.recipientId) ?? null : null,
        contactId: event.contactId,
        recipientId: event.recipientId,
        device: parsed.device,
        client: parsed.client,
      };
    }),
    privacyNote:
      "Pixel opens may be inflated by Apple Mail Privacy Protection and secure-link scanners. Unique opens count first tracked open per recipient, not verified humans.",
  };
}

export async function getContactEngagementReport(
  organizationId: string,
  range: DateRange,
) {
  const events = await prisma.contactEvent.findMany({
    where: {
      organizationId,
      createdAt: { gte: range.from, lte: range.to },
      type: {
        in: [
          "campaign_sent",
          "email_opened",
          "link_clicked",
          "unsubscribed",
          "bounced",
          "complained",
        ],
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      contact: { select: { id: true, email: true, firstName: true, lastName: true } },
    },
  });

  return events.map((event) => ({
    id: event.id,
    type: event.type,
    title: event.title,
    description: event.description,
    campaignId: event.campaignId,
    createdAt: event.createdAt,
    contact: {
      id: event.contact.id,
      email: event.contact.email,
      name: [event.contact.firstName, event.contact.lastName].filter(Boolean).join(" "),
    },
  }));
}

export async function getListPerformanceReport(organizationId: string) {
  const lists = await prisma.contactList.findMany({
    where: { organizationId },
    include: {
      _count: { select: { members: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  const rows = [];
  for (const list of lists) {
    const memberIds = await prisma.contactListMember.findMany({
      where: { listId: list.id },
      select: { contactId: true },
      take: 5000,
    });
    const contactIds = memberIds.map((m) => m.contactId);
    const [subscribed, opens, clicks] = contactIds.length
      ? await Promise.all([
          prisma.contact.count({
            where: { id: { in: contactIds }, status: "subscribed", suppressed: false },
          }),
          prisma.contactEvent.count({
            where: { organizationId, contactId: { in: contactIds }, type: "email_opened" },
          }),
          prisma.contactEvent.count({
            where: { organizationId, contactId: { in: contactIds }, type: "link_clicked" },
          }),
        ])
      : [0, 0, 0];

    rows.push({
      id: list.id,
      name: list.name,
      members: list._count.members,
      subscribed,
      opens,
      clicks,
    });
  }
  return rows;
}

export async function getSegmentPerformanceReport(organizationId: string) {
  const segments = await prisma.segment.findMany({
    where: { organizationId },
    orderBy: { updatedAt: "desc" },
  });
  return segments.map((segment) => ({
    id: segment.id,
    name: segment.name,
    description: segment.description,
    updatedAt: segment.updatedAt,
  }));
}

export async function getAutomationPerformanceReport(organizationId: string) {
  const automations = await prisma.automation.findMany({
    where: { organizationId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      enrolledCount: true,
      activeCount: true,
      completedCount: true,
      emailsSent: true,
      emailsOpened: true,
      emailsClicked: true,
      failedCount: true,
      exitedCount: true,
    },
  });

  return automations.map((item) => ({
    ...item,
    openRate: safeRate(item.emailsOpened, item.emailsSent),
    clickRate: safeRate(item.emailsClicked, item.emailsSent),
  }));
}

export function toCsv(rows: Array<Record<string, unknown>>) {
  if (!rows.length) return "message\nNo data\n";
  const headers = Object.keys(rows[0]!);
  const escape = (value: unknown) => {
    const text = value == null ? "" : String(value);
    if (/[",\n]/.test(text)) return `"${text.replaceAll('"', '""')}"`;
    return text;
  };
  return `${headers.join(",")}\n${rows
    .map((row) => headers.map((header) => escape(row[header])).join(","))
    .join("\n")}\n`;
}
