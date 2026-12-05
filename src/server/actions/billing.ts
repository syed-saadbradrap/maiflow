"use server";

import { requireRole, requireWorkspace } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  cancelSubscription,
  changePlan,
  createCheckoutSession,
  createCustomerPortalSession,
  getBillingOverview,
  renewSubscription,
  startTrial,
} from "@/server/services/billing";
import { getUsageSnapshot, resetMonthlyUsage } from "@/server/services/usage";
import { listPlans } from "@/server/services/plans";
import {
  changePlanSchema,
  checkoutSchema,
  startTrialSchema,
} from "@/lib/validations/billing";

function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}

export async function getBillingOverviewAction() {
  try {
    const workspace = await requireWorkspace();
    const [overview, usage] = await Promise.all([
      getBillingOverview(workspace.organizationId),
      getUsageSnapshot(workspace.organizationId),
    ]);
    return { ok: true as const, overview, usage };
  } catch (error) {
    return actionError(error);
  }
}

export async function createCheckoutAction(raw: unknown) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const input = checkoutSchema.parse(raw);
    const session = await createCheckoutSession({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      planKey: input.planKey,
      interval: input.interval,
      customerEmail: workspace.session.user.email,
      trial: input.trial,
    });
    return { ok: true as const, ...session };
  } catch (error) {
    return actionError(error);
  }
}

export async function openBillingPortalAction() {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const session = await createCustomerPortalSession({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
    });
    return { ok: true as const, ...session };
  } catch (error) {
    return actionError(error);
  }
}

export async function changePlanAction(raw: unknown) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const input = changePlanSchema.parse(raw);
    const result = await changePlan({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      planKey: input.planKey,
      interval: input.interval,
    });
    // Client billing panel owns UI; skip remounting revalidatePath.
    return { ok: true as const, result };
  } catch (error) {
    return actionError(error);
  }
}

export async function cancelSubscriptionAction(immediately = false) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const billing = await cancelSubscription({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      immediately,
    });
    // Client billing panel owns UI; skip remounting revalidatePath.
    return { ok: true as const, billing };
  } catch (error) {
    return actionError(error);
  }
}

export async function renewSubscriptionAction() {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const billing = await renewSubscription({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
    });
    // Client billing panel owns UI; skip remounting revalidatePath.
    return { ok: true as const, billing };
  } catch (error) {
    return actionError(error);
  }
}

export async function startTrialAction(raw: unknown) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const input = startTrialSchema.parse(raw);
    const billing = await startTrial({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      planKey: input.planKey,
      days: input.days,
    });
    // Client billing panel owns UI; skip remounting revalidatePath.
    return { ok: true as const, billing };
  } catch (error) {
    return actionError(error);
  }
}

export async function resetUsageAction() {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const usage = await resetMonthlyUsage(workspace.organizationId);
    // Client billing panel owns UI; skip remounting revalidatePath.
    return { ok: true as const, usage };
  } catch (error) {
    return actionError(error);
  }
}

export async function listPlansAction() {
  try {
    await requireRole(["owner", "admin"]);
    const plans = await listPlans({ includeInactive: false });
    return { ok: true as const, plans };
  } catch (error) {
    return actionError(error);
  }
}
