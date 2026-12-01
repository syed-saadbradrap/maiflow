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
      orderBy: { updatedAt: "desc" },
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
    }),
    prisma.contactList.count({ where: { organizationId } }),
    prisma.emailTemplate.count({ where: { organizationId } }),
    prisma.organizationSettings.findUnique({ where: { organizationId } }),
  ]);

  const emailsSent = campaignAgg._sum.emailsSent ?? 0;
  const emailsDelivered = campaignAgg._sum.emailsDelivered ?? 0;
  const emailsOpened = campaignAgg._sum.emailsOpened ?? 0;
  const emailsClicked = campaignAgg._sum.emailsClicked ?? 0;
  const emailsBounced = campaignAgg._sum.emailsBounced ?? 0;
  const emailsUnsubscribed = campaignAgg._sum.emailsUnsubscribed ?? 0;

  const growth = await getAudienceGrowth(organizationId);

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
        href: "/campaigns",
        done: totalCampaigns > 0,
      },
    ],
  };
}

async function getAudienceGrowth(organizationId: string) {
  const since = new Date();
  since.setDate(since.getDate() - 6);
  since.setHours(0, 0, 0, 0);

  const contacts = await prisma.contact.findMany({
    where: {
      organizationId,
      createdAt: { gte: since },
    },
    select: { createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  const days: Array<{ label: string; contacts: number; key: string }> = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    date.setHours(0, 0, 0, 0);
    const key = date.toISOString().slice(0, 10);
    days.push({
      key,
      label: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      contacts: 0,
    });
  }

  for (const contact of contacts) {
    const key = contact.createdAt.toISOString().slice(0, 10);
    const bucket = days.find((day) => day.key === key);
    if (bucket) bucket.contacts += 1;
  }

  return days.map(({ label, contacts: count }) => ({ label, contacts: count }));
}
