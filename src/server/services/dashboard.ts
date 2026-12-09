import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { rate } from "@/lib/utils/format";

export async function getDashboardMetrics(organizationId: string) {
  const [
    totalContacts,
    totalCampaigns,
    campaignAgg,
    recentCampaigns,
    activities,
    listCount,
    templateCount,
    settings,
    growth,
  ] = await Promise.all([
    prisma.contact.count({ where: { organizationId } }),
    prisma.campaign.count({ where: { organizationId } }),
    prisma.campaign.aggregate({
      where: { organizationId },
      _sum: {
        emailsSent: true,
        emailsDelivered: true,
        emailsOpened: true,
        emailsClicked: true,
        emailsBounced: true,
        emailsUnsubscribed: true,
      },
    }),
    prisma.campaign.findMany({
      where: { organizationId },
      // createdAt already indexed; avoids slow updatedAt sort on large tenants.
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        status: true,
        sentAt: true,
        emailsSent: true,
        emailsOpened: true,
        emailsClicked: true,
      },
    }),
    prisma.activity.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        type: true,
        title: true,
        description: true,
        createdAt: true,
      },
    }),
    prisma.contactList.count({ where: { organizationId } }),
    prisma.emailTemplate.count({ where: { organizationId } }),
    prisma.organizationSettings.findUnique({
      where: { organizationId },
      select: { fromEmail: true },
    }),
    getAudienceGrowth(organizationId),
  ]);

  const emailsSent = campaignAgg._sum.emailsSent ?? 0;
  const emailsDelivered = campaignAgg._sum.emailsDelivered ?? 0;
  const emailsOpened = campaignAgg._sum.emailsOpened ?? 0;
  const emailsClicked = campaignAgg._sum.emailsClicked ?? 0;
  const emailsBounced = campaignAgg._sum.emailsBounced ?? 0;
  const emailsUnsubscribed = campaignAgg._sum.emailsUnsubscribed ?? 0;

  return {
    totals: {
      contacts: totalContacts,
      campaigns: totalCampaigns,
      emailsSent,
      emailsDelivered,
      openRate: rate(emailsOpened, emailsDelivered || emailsSent),
      clickRate: rate(emailsClicked, emailsDelivered || emailsSent),
      bounceRate: rate(emailsBounced, emailsSent),
      unsubscribeRate: rate(emailsUnsubscribed, emailsDelivered || emailsSent),
    },
    recentCampaigns,
    activities,
    growth,
    checklist: [
      {
        id: "verify-sender",
        label: "Configure sender defaults",
        href: "/settings",
        done: Boolean(settings?.fromEmail),
      },
      {
        id: "import-contacts",
        label: "Add your first contacts",
        href: "/contacts",
        done: totalContacts > 0,
      },
      {
        id: "create-list",
        label: "Create an audience list",
        href: "/lists",
        done: listCount > 0,
      },
      {
        id: "create-template",
        label: "Create an email template",
        href: "/email-templates",
        done: templateCount > 0,
      },
      {
        id: "create-campaign",
        label: "Draft your first campaign",
        href: "/campaigns/new",
        done: totalCampaigns > 0,
      },
    ],
  };
}

async function getAudienceGrowth(organizationId: string) {
  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);

  const rows = await prisma.$queryRaw<Array<{ day: Date; count: bigint }>>(Prisma.sql`
    SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count
    FROM "contact"
    WHERE "organizationId" = ${organizationId}
      AND "createdAt" >= ${since}
    GROUP BY 1
    ORDER BY 1 ASC
  `);

  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = new Date(row.day).toISOString().slice(0, 10);
    counts.set(key, Number(row.count));
  }

  const days: Array<{ label: string; contacts: number }> = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    date.setHours(0, 0, 0, 0);
    const key = date.toISOString().slice(0, 10);
    days.push({
      label: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      contacts: counts.get(key) ?? 0,
    });
  }

  return days;
}
