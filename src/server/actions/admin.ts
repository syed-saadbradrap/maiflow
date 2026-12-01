"use server";

import { revalidatePath } from "next/cache";
import type { PlatformRole } from "@prisma/client";
import { AppError, toErrorResponse } from "@/lib/errors";
import { requirePlatformPermission } from "@/lib/auth/platform-admin";
import {
  adminPlanCreateSchema,
  adminPlanUpdateSchema,
  abuseReportCreateSchema,
  abuseReportResolveSchema,
  adminUserSearchSchema,
  orgSearchSchema,
  retryJobSchema,
  retryQueueSchema,
  setMemberRoleSchema,
  setPlatformRoleSchema,
  suspendOrgSchema,
  suspendUserSchema,
} from "@/lib/validations/admin";
import {
  getPlatformUserDetail,
  reactivateUser,
  searchPlatformUsers,
  setOrganizationMemberRole,
  setUserPlatformRole,
  suspendUser,
} from "@/server/services/admin-users";
import {
  getOrganizationAdminDetail,
  reactivateOrganization,
  searchOrganizations,
  suspendOrganization,
} from "@/server/services/admin-organizations";
import { createPlan, listPlans, updatePlan } from "@/server/services/plans";
import {
  listFailedJobs,
  retryAllFailedJobs,
  retryFailedJob,
} from "@/server/services/admin-infrastructure";
import {
  createAbuseReport,
  resolveAbuseReport,
} from "@/server/services/admin-compliance";
import type { QueueName } from "@/lib/queue";

function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}

function revalidateAdmin(paths: string[] = ["/admin"]) {
  for (const path of paths) revalidatePath(path);
}

export async function searchUsersAction(raw: unknown) {
  try {
    await requirePlatformPermission("users:read");
    const input = adminUserSearchSchema.parse(raw ?? {});
    const result = await searchPlatformUsers({
      q: input.q,
      page: input.page,
      pageSize: input.pageSize,
      suspended: input.suspended === "true" ? true : input.suspended === "false" ? false : undefined,
      platformRole: input.platformRole,
    });
    return { ok: true as const, ...result };
  } catch (error) {
    return actionError(error);
  }
}

export async function getUserDetailAction(userId: string) {
  try {
    await requirePlatformPermission("users:read");
    const detail = await getPlatformUserDetail(userId);
    return { ok: true as const, detail };
  } catch (error) {
    return actionError(error);
  }
}

export async function suspendUserAction(raw: unknown) {
  try {
    const admin = await requirePlatformPermission("users:write");
    const input = suspendUserSchema.parse(raw);
    const user = await suspendUser({
      actorId: admin.userId,
      userId: input.userId,
      reason: input.reason,
    });
    revalidateAdmin(["/admin", "/admin/users", `/admin/users/${input.userId}`]);
    return { ok: true as const, user };
  } catch (error) {
    return actionError(error);
  }
}

export async function reactivateUserAction(userId: string) {
  try {
    const admin = await requirePlatformPermission("users:write");
    const user = await reactivateUser({ actorId: admin.userId, userId });
    revalidateAdmin(["/admin", "/admin/users", `/admin/users/${userId}`]);
    return { ok: true as const, user };
  } catch (error) {
    return actionError(error);
  }
}

export async function setPlatformRoleAction(raw: unknown) {
  try {
    const admin = await requirePlatformPermission("users:roles");
    const input = setPlatformRoleSchema.parse(raw);
    const user = await setUserPlatformRole({
      actorId: admin.userId,
      actorRole: admin.platformRole,
      userId: input.userId,
      platformRole: input.platformRole as PlatformRole,
    });
    revalidateAdmin(["/admin/users", `/admin/users/${input.userId}`]);
    return { ok: true as const, user };
  } catch (error) {
    return actionError(error);
  }
}

export async function setMemberRoleAction(raw: unknown) {
  try {
    const admin = await requirePlatformPermission("users:write");
    const input = setMemberRoleSchema.parse(raw);
    const membership = await setOrganizationMemberRole({
      actorId: admin.userId,
      organizationId: input.organizationId,
      userId: input.userId,
      role: input.role,
    });
    revalidateAdmin([
      `/admin/users/${input.userId}`,
      `/admin/organizations/${input.organizationId}`,
    ]);
    return { ok: true as const, membership };
  } catch (error) {
    return actionError(error);
  }
}

export async function searchOrganizationsAction(raw: unknown) {
  try {
    await requirePlatformPermission("organizations:read");
    const input = orgSearchSchema.parse(raw ?? {});
    const result = await searchOrganizations(input);
    return { ok: true as const, ...result };
  } catch (error) {
    return actionError(error);
  }
}

export async function getOrganizationDetailAction(organizationId: string) {
  try {
    await requirePlatformPermission("organizations:read");
    const detail = await getOrganizationAdminDetail(organizationId);
    return { ok: true as const, detail };
  } catch (error) {
    return actionError(error);
  }
}

export async function suspendOrganizationAction(raw: unknown) {
  try {
    const admin = await requirePlatformPermission("organizations:write");
    const input = suspendOrgSchema.parse(raw);
    const organization = await suspendOrganization({
      actorId: admin.userId,
      organizationId: input.organizationId,
      reason: input.reason,
    });
    revalidateAdmin([
      "/admin",
      "/admin/organizations",
      `/admin/organizations/${input.organizationId}`,
    ]);
    return { ok: true as const, organization };
  } catch (error) {
    return actionError(error);
  }
}

export async function reactivateOrganizationAction(organizationId: string) {
  try {
    const admin = await requirePlatformPermission("organizations:write");
    const organization = await reactivateOrganization({
      actorId: admin.userId,
      organizationId,
    });
    revalidateAdmin([
      "/admin",
      "/admin/organizations",
      `/admin/organizations/${organizationId}`,
    ]);
    return { ok: true as const, organization };
  } catch (error) {
    return actionError(error);
  }
}

export async function listAdminPlansAction() {
  try {
    await requirePlatformPermission("plans:read");
    const plans = await listPlans({ includeInactive: true });
    return { ok: true as const, plans };
  } catch (error) {
    return actionError(error);
  }
}

export async function createAdminPlanAction(raw: unknown) {
  try {
    await requirePlatformPermission("plans:write");
    const input = adminPlanCreateSchema.parse(raw);
    const plan = await createPlan(input);
    revalidateAdmin(["/admin/plans", "/settings/plans", "/settings/billing"]);
    return { ok: true as const, plan };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateAdminPlanAction(raw: unknown) {
  try {
    await requirePlatformPermission("plans:write");
    const input = adminPlanUpdateSchema.parse(raw);
    const { planId, ...data } = input;
    const plan = await updatePlan(planId, data);
    revalidateAdmin(["/admin/plans", "/settings/plans", "/settings/billing"]);
    return { ok: true as const, plan };
  } catch (error) {
    return actionError(error);
  }
}

export async function listFailedJobsAction(queueName?: QueueName) {
  try {
    await requirePlatformPermission("infrastructure:read");
    const jobs = await listFailedJobs({ queueName, limit: 50 });
    return { ok: true as const, jobs };
  } catch (error) {
    return actionError(error);
  }
}

export async function retryFailedJobAction(raw: unknown) {
  try {
    const admin = await requirePlatformPermission("infrastructure:write");
    const input = retryJobSchema.parse(raw);
    const result = await retryFailedJob({
      actorId: admin.userId,
      queueName: input.queueName,
      jobId: input.jobId,
    });
    revalidateAdmin(["/admin/infrastructure", "/admin/system"]);
    return { ok: true as const, ...result };
  } catch (error) {
    return actionError(error);
  }
}

export async function retryFailedQueueAction(raw: unknown) {
  try {
    const admin = await requirePlatformPermission("infrastructure:write");
    const input = retryQueueSchema.parse(raw);
    const result = await retryAllFailedJobs({
      actorId: admin.userId,
      queueName: input.queueName,
      limit: input.limit,
    });
    revalidateAdmin(["/admin/infrastructure", "/admin/system"]);
    return { ok: true as const, ...result };
  } catch (error) {
    return actionError(error);
  }
}

export async function createAbuseReportAction(raw: unknown) {
  try {
    const admin = await requirePlatformPermission("compliance:write");
    const input = abuseReportCreateSchema.parse(raw);
    const report = await createAbuseReport({
      actorId: admin.userId,
      ...input,
    });
    revalidateAdmin(["/admin/compliance"]);
    return { ok: true as const, report };
  } catch (error) {
    return actionError(error);
  }
}

export async function resolveAbuseReportAction(raw: unknown) {
  try {
    const admin = await requirePlatformPermission("compliance:write");
    const input = abuseReportResolveSchema.parse(raw);
    const report = await resolveAbuseReport({
      actorId: admin.userId,
      reportId: input.reportId,
      resolution: input.resolution,
      status: input.status,
    });
    revalidateAdmin(["/admin/compliance"]);
    return { ok: true as const, report };
  } catch (error) {
    return actionError(error);
  }
}
