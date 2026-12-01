import { EntitlementError } from "@/lib/errors";
import { ensureBillingAccount } from "@/server/services/billing";
import { getUsageSnapshot } from "@/server/services/usage";
import type { PlanFeatureKey } from "@/lib/billing/plans";
import { prisma } from "@/lib/db/prisma";

const ACTIVE_STATUSES = new Set(["trialing", "active"]);

export async function assertSubscriptionUsable(organizationId: string) {
  const billing = await ensureBillingAccount(organizationId);
  if (billing.status === "past_due" || billing.status === "unpaid") {
    throw new EntitlementError("Subscription payment is past due. Update billing to continue.", {
      status: billing.status,
      paymentStatus: billing.paymentStatus,
    });
  }
  if (billing.status === "canceled" && billing.plan !== "free") {
    throw new EntitlementError("Subscription is canceled. Renew or choose a plan to continue.", {
      status: billing.status,
    });
  }
  if (billing.status === "incomplete") {
    throw new EntitlementError("Subscription setup is incomplete. Complete checkout to continue.", {
      status: billing.status,
    });
  }
  return billing;
}

export async function assertWithinContactLimit(organizationId: string, additional = 1) {
  await assertSubscriptionUsable(organizationId);
  const usage = await getUsageSnapshot(organizationId);
  if (usage.contacts + additional > usage.limits.contactLimit) {
    throw new EntitlementError("Contact limit reached for your plan.", {
      metric: "contacts",
      used: usage.contacts,
      limit: usage.limits.contactLimit,
    });
  }
}

export async function assertWithinEmailLimit(organizationId: string, additional = 1) {
  await assertSubscriptionUsable(organizationId);
  const usage = await getUsageSnapshot(organizationId);
  if (usage.emailsSent + additional > usage.limits.emailLimit) {
    throw new EntitlementError("Monthly email sending limit reached for your plan.", {
      metric: "emails",
      used: usage.emailsSent,
      limit: usage.limits.emailLimit,
    });
  }
}

export async function assertWithinCampaignLimit(organizationId: string) {
  await assertSubscriptionUsable(organizationId);
  const usage = await getUsageSnapshot(organizationId);
  if (usage.campaignsCreated + 1 > usage.limits.campaignLimit) {
    throw new EntitlementError("Monthly campaign limit reached for your plan.", {
      metric: "campaigns",
      used: usage.campaignsCreated,
      limit: usage.limits.campaignLimit,
    });
  }
}

export async function assertWithinAutomationLimit(organizationId: string) {
  await assertSubscriptionUsable(organizationId);
  const usage = await getUsageSnapshot(organizationId);
  if (usage.automationsActive + 1 > usage.limits.automationLimit) {
    throw new EntitlementError("Automation limit reached for your plan.", {
      metric: "automations",
      used: usage.automationsActive,
      limit: usage.limits.automationLimit,
    });
  }
}

export async function assertWithinTeamMemberLimit(organizationId: string) {
  await assertSubscriptionUsable(organizationId);
  const usage = await getUsageSnapshot(organizationId);
  if (usage.teamMembers + 1 > usage.limits.teamMemberLimit) {
    throw new EntitlementError("Team member limit reached for your plan.", {
      metric: "teamMembers",
      used: usage.teamMembers,
      limit: usage.limits.teamMemberLimit,
    });
  }
}

export async function assertFeatureEnabled(organizationId: string, feature: PlanFeatureKey) {
  const billing = await ensureBillingAccount(organizationId);
  const plan = billing.planId
    ? await prisma.plan.findUnique({ where: { id: billing.planId } })
    : await prisma.plan.findUnique({ where: { key: billing.plan } });

  const features = Array.isArray(plan?.features)
    ? (plan?.features as string[])
    : [];

  if (!features.includes(feature)) {
    throw new EntitlementError(`Feature "${feature}" is not available on the ${billing.plan} plan.`, {
      feature,
      plan: billing.plan,
    });
  }
}

export function isSubscriptionActiveStatus(status: string) {
  return ACTIVE_STATUSES.has(status);
}
