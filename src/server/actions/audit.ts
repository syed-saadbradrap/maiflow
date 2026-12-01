"use server";

import { z } from "zod";
import { requireWorkspacePermission } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  exportWorkspaceAuditLogsCsv,
  listWorkspaceAuditLogs,
} from "@/server/services/workspace-audit";

function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().optional(),
  action: z.string().optional(),
  resourceType: z.string().optional(),
  from: z.string().datetime().optional().nullable(),
  to: z.string().datetime().optional().nullable(),
});

export async function listWorkspaceAuditLogsAction(raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("audit:read");
    const input = listSchema.parse(raw ?? {});
    const data = await listWorkspaceAuditLogs({
      organizationId: workspace.organizationId,
      page: input.page,
      pageSize: input.pageSize,
      q: input.q,
      action: input.action,
      resourceType: input.resourceType,
      from: input.from ? new Date(input.from) : null,
      to: input.to ? new Date(input.to) : null,
    });
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function exportWorkspaceAuditLogsAction(raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("audit:read");
    const input = listSchema.parse(raw ?? {});
    const csv = await exportWorkspaceAuditLogsCsv({
      organizationId: workspace.organizationId,
      q: input.q,
      action: input.action,
      resourceType: input.resourceType,
      from: input.from ? new Date(input.from) : null,
      to: input.to ? new Date(input.to) : null,
    });
    return { ok: true as const, csv };
  } catch (error) {
    return actionError(error);
  }
}
