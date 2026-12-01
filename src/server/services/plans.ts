import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import {
  DEFAULT_PLAN_DEFINITIONS,
  planLimitsFromDefinition,
  type PlanDefinition,
} from "@/lib/billing/plans";

export async function ensureDefaultPlans() {
  for (const definition of DEFAULT_PLAN_DEFINITIONS) {
    await prisma.plan.upsert({
      where: { key: definition.key },
      update: {
        name: definition.name,
        description: definition.description,
        monthlyPriceCents: definition.monthlyPriceCents,
        yearlyPriceCents: definition.yearlyPriceCents,
        contactLimit: definition.contactLimit,
        emailLimit: definition.emailLimit,
        teamMemberLimit: definition.teamMemberLimit,
        automationLimit: definition.automationLimit,
        campaignLimit: definition.campaignLimit,
        features: definition.features,
        sortOrder: definition.sortOrder,
        isActive: true,
        isPublic: true,
      },
      create: {
        key: definition.key,
        name: definition.name,
        description: definition.description,
        monthlyPriceCents: definition.monthlyPriceCents,
        yearlyPriceCents: definition.yearlyPriceCents,
        contactLimit: definition.contactLimit,
        emailLimit: definition.emailLimit,
        teamMemberLimit: definition.teamMemberLimit,
        automationLimit: definition.automationLimit,
        campaignLimit: definition.campaignLimit,
        features: definition.features,
        sortOrder: definition.sortOrder,
        isActive: true,
        isPublic: true,
      },
    });
  }
}

export async function listPlans(options?: { includeInactive?: boolean }) {
  await ensureDefaultPlans();
  return prisma.plan.findMany({
    where: options?.includeInactive ? undefined : { isActive: true, isPublic: true },
    orderBy: { sortOrder: "asc" },
  });
}

export async function getPlanByKey(key: string) {
  await ensureDefaultPlans();
  const plan = await prisma.plan.findUnique({ where: { key } });
  if (!plan) throw new NotFoundError(`Plan "${key}" not found`);
  return plan;
}

export type PlanUpdateInput = {
  name?: string;
  description?: string | null;
  monthlyPriceCents?: number;
  yearlyPriceCents?: number;
  contactLimit?: number;
  emailLimit?: number;
  teamMemberLimit?: number;
  automationLimit?: number;
  campaignLimit?: number;
  features?: string[];
  stripePriceIdMonthly?: string | null;
  stripePriceIdYearly?: string | null;
  isActive?: boolean;
  isPublic?: boolean;
  sortOrder?: number;
};

export type PlanCreateInput = {
  key: string;
  name: string;
  description?: string | null;
  monthlyPriceCents?: number;
  yearlyPriceCents?: number;
  contactLimit?: number;
  emailLimit?: number;
  teamMemberLimit?: number;
  automationLimit?: number;
  campaignLimit?: number;
  features?: string[];
  stripePriceIdMonthly?: string | null;
  stripePriceIdYearly?: string | null;
  isActive?: boolean;
  isPublic?: boolean;
  sortOrder?: number;
};

export async function createPlan(input: PlanCreateInput) {
  const key = input.key.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
  if (!key) throw new ValidationError("Plan key is required");
  if (!input.name.trim()) throw new ValidationError("Plan name is required");

  const existing = await prisma.plan.findUnique({ where: { key } });
  if (existing) throw new ValidationError(`Plan key "${key}" already exists`);

  return prisma.plan.create({
    data: {
      key,
      name: input.name.trim(),
      description: input.description ?? null,
      monthlyPriceCents: input.monthlyPriceCents ?? 0,
      yearlyPriceCents: input.yearlyPriceCents ?? 0,
      contactLimit: input.contactLimit ?? 500,
      emailLimit: input.emailLimit ?? 2000,
      teamMemberLimit: input.teamMemberLimit ?? 1,
      automationLimit: input.automationLimit ?? 1,
      campaignLimit: input.campaignLimit ?? 5,
      features: (input.features ?? []) as Prisma.InputJsonValue,
      stripePriceIdMonthly: input.stripePriceIdMonthly ?? null,
      stripePriceIdYearly: input.stripePriceIdYearly ?? null,
      isActive: input.isActive ?? true,
      isPublic: input.isPublic ?? true,
      sortOrder: input.sortOrder ?? 100,
    },
  });
}

export async function updatePlan(planId: string, input: PlanUpdateInput) {
  const existing = await prisma.plan.findUnique({ where: { id: planId } });
  if (!existing) throw new NotFoundError("Plan not found");

  if (input.monthlyPriceCents !== undefined && input.monthlyPriceCents < 0) {
    throw new ValidationError("Monthly price must be >= 0");
  }
  if (input.yearlyPriceCents !== undefined && input.yearlyPriceCents < 0) {
    throw new ValidationError("Yearly price must be >= 0");
  }

  return prisma.plan.update({
    where: { id: planId },
    data: {
      name: input.name,
      description: input.description === undefined ? undefined : input.description,
      monthlyPriceCents: input.monthlyPriceCents,
      yearlyPriceCents: input.yearlyPriceCents,
      contactLimit: input.contactLimit,
      emailLimit: input.emailLimit,
      teamMemberLimit: input.teamMemberLimit,
      automationLimit: input.automationLimit,
      campaignLimit: input.campaignLimit,
      features:
        input.features === undefined
          ? undefined
          : (input.features as Prisma.InputJsonValue),
      stripePriceIdMonthly:
        input.stripePriceIdMonthly === undefined ? undefined : input.stripePriceIdMonthly,
      stripePriceIdYearly:
        input.stripePriceIdYearly === undefined ? undefined : input.stripePriceIdYearly,
      isActive: input.isActive,
      isPublic: input.isPublic,
      sortOrder: input.sortOrder,
    },
  });
}

export function applyPlanLimitsToBilling(plan: {
  contactLimit: number;
  emailLimit: number;
  teamMemberLimit: number;
  automationLimit: number;
  campaignLimit: number;
}) {
  return {
    contactLimit: plan.contactLimit,
    emailLimit: plan.emailLimit,
    teamMemberLimit: plan.teamMemberLimit,
    automationLimit: plan.automationLimit,
    campaignLimit: plan.campaignLimit,
  };
}

export function definitionForKey(key: string): PlanDefinition | undefined {
  return DEFAULT_PLAN_DEFINITIONS.find((plan) => plan.key === key);
}

export { planLimitsFromDefinition };
