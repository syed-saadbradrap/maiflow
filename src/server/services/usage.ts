import { prisma } from "@/lib/db/prisma";
import { ensureBillingAccount } from "@/server/services/billing";

export type UsageSnapshot = {
  periodStart: Date;
  periodEnd: Date;
  contacts: number;
  emailsSent: number;
  campaignsCreated: number;
  automationsActive: number;
  teamMembers: number;
  limits: {
    contactLimit: number;
    emailLimit: number;
    campaignLimit: number;
    automationLimit: number;
    teamMemberLimit: number;
  };
  warnings: Array<{ metric: string; used: number; limit: number; ratio: number }>;
  overLimit: Array<{ metric: string; used: number; limit: number }>;
};

function currentPeriodBounds(now = new Date()) {
  const periodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const periodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { periodStart, periodEnd };
}

export async function ensureUsageMeter(organizationId: string, now = new Date()) {
  const { periodStart, periodEnd } = currentPeriodBounds(now);
  const existing = await prisma.usageMeter.findUnique({
    where: {
      organizationId_periodStart: { organizationId, periodStart },
    },
  });
  if (existing) return existing;

  return prisma.usageMeter.create({
    data: {
      organizationId,
      periodStart,
      periodEnd,
    },
  });
}

async function liveCounts(organizationId: string) {
  const [contacts, automationsActive, teamMembers, campaignsCreated] = await Promise.all([
    prisma.contact.count({ where: { organizationId } }),
    prisma.automation.count({
      where: { organizationId, status: { in: ["active", "paused"] } },
    }),
    prisma.member.count({ where: { organizationId } }),
    prisma.campaign.count({
      where: {
        organizationId,
        createdAt: {
          gte: currentPeriodBounds().periodStart,
          lt: currentPeriodBounds().periodEnd,
        },
      },
    }),
  ]);
  return { contacts, automationsActive, teamMembers, campaignsCreated };
}

export async function refreshUsageMeter(organizationId: string) {
  const billing = await ensureBillingAccount(organizationId);
  const meter = await ensureUsageMeter(organizationId);
  const live = await liveCounts(organizationId);

  const updated = await prisma.usageMeter.update({
    where: { id: meter.id },
    data: {
      contacts: live.contacts,
      campaignsCreated: live.campaignsCreated,
      automationsActive: live.automationsActive,
      teamMembers: live.teamMembers,
      emailsSent: billing.emailsSentMonth,
    },
  });

  return { meter: updated, billing };
}

export async function getUsageSnapshot(organizationId: string): Promise<UsageSnapshot> {
  const { meter, billing } = await refreshUsageMeter(organizationId);
  const limits = {
    contactLimit: billing.contactLimit,
    emailLimit: billing.emailLimit,
    campaignLimit: billing.campaignLimit,
    automationLimit: billing.automationLimit,
    teamMemberLimit: billing.teamMemberLimit,
  };

  const rows: Array<[string, number, number]> = [
    ["contacts", meter.contacts, limits.contactLimit],
    ["emails", meter.emailsSent, limits.emailLimit],
    ["campaigns", meter.campaignsCreated, limits.campaignLimit],
    ["automations", meter.automationsActive, limits.automationLimit],
    ["teamMembers", meter.teamMembers, limits.teamMemberLimit],
  ];

  const warnings: UsageSnapshot["warnings"] = [];
  const overLimit: UsageSnapshot["overLimit"] = [];

  for (const [metric, used, limit] of rows) {
    if (limit <= 0) continue;
    const ratio = used / limit;
    if (used >= limit) {
      overLimit.push({ metric, used, limit });
    } else if (ratio >= 0.8) {
      warnings.push({ metric, used, limit, ratio });
    }
  }

  return {
    periodStart: meter.periodStart,
    periodEnd: meter.periodEnd,
    contacts: meter.contacts,
    emailsSent: meter.emailsSent,
    campaignsCreated: meter.campaignsCreated,
    automationsActive: meter.automationsActive,
    teamMembers: meter.teamMembers,
    limits,
    warnings,
    overLimit,
  };
}

export async function resetMonthlyUsage(organizationId: string, now = new Date()) {
  const billing = await ensureBillingAccount(organizationId);
  const { periodStart, periodEnd } = currentPeriodBounds(now);

  await prisma.billingAccount.update({
    where: { id: billing.id },
    data: {
      emailsSentMonth: 0,
      campaignsCreatedMonth: 0,
      usageResetAt: now,
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
    },
  });

  await ensureUsageMeter(organizationId, now);
  return getUsageSnapshot(organizationId);
}

export async function incrementEmailUsage(organizationId: string, count = 1) {
  const billing = await ensureBillingAccount(organizationId);
  const updated = await prisma.billingAccount.update({
    where: { id: billing.id },
    data: { emailsSentMonth: { increment: count } },
  });
  const meter = await ensureUsageMeter(organizationId);
  await prisma.usageMeter.update({
    where: { id: meter.id },
    data: { emailsSent: updated.emailsSentMonth },
  });
  return updated;
}

export async function incrementCampaignUsage(organizationId: string) {
  const billing = await ensureBillingAccount(organizationId);
  const updated = await prisma.billingAccount.update({
    where: { id: billing.id },
    data: { campaignsCreatedMonth: { increment: 1 } },
  });
  const meter = await ensureUsageMeter(organizationId);
  await prisma.usageMeter.update({
    where: { id: meter.id },
    data: { campaignsCreated: { increment: 1 } },
  });
  return updated;
}
