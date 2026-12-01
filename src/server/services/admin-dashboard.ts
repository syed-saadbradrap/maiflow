import { prisma } from "@/lib/db/prisma";
import { getQueueHealthSummary } from "@/server/services/admin-infrastructure";
import { getSystemHealth } from "@/server/services/admin-system";

export async function getAdminDashboard() {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [
    totalUsers,
    suspendedUsers,
    totalOrganizations,
    suspendedOrganizations,
    activeSubscriptions,
    totalContacts,
    totalCampaigns,
    emailsSentAgg,
    emailsSentToday,
    providerConfigs,
    recentActivity,
    queueHealth,
    systemHealth,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { suspendedAt: { not: null } } }),
    prisma.organization.count(),
    prisma.organization.count({ where: { status: "suspended" } }),
    prisma.billingAccount.count({
      where: { status: { in: ["active", "trialing"] } },
    }),
    prisma.contact.count(),
    prisma.campaign.count(),
    prisma.campaign.aggregate({ _sum: { emailsSent: true } }),
    prisma.emailTrackingEvent.count({
      where: { type: "sent", createdAt: { gte: startOfDay } },
    }),
    prisma.emailProviderConfig.groupBy({
      by: ["type", "isActive"],
      _count: { _all: true },
    }),
    prisma.activity.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { organization: { select: { id: true, name: true, slug: true } } },
    }),
    getQueueHealthSummary(),
    getSystemHealth(),
  ]);

  return {
    totals: {
      users: totalUsers,
      suspendedUsers,
      organizations: totalOrganizations,
      suspendedOrganizations,
      activeSubscriptions,
      contacts: totalContacts,
      campaigns: totalCampaigns,
      emailsSent: emailsSentAgg._sum.emailsSent ?? 0,
      emailsSentToday,
    },
    providers: providerConfigs.map((row) => ({
      type: row.type,
      isActive: row.isActive,
      count: row._count._all,
    })),
    queueHealth,
    systemHealth,
    recentActivity: recentActivity.map((item) => ({
      id: item.id,
      type: item.type,
      title: item.title,
      description: item.description,
      createdAt: item.createdAt,
      organization: item.organization,
    })),
  };
}
