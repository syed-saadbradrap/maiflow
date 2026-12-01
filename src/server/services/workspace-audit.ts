import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";

export type WorkspaceAuditQuery = {
  organizationId: string;
  page?: number;
  pageSize?: number;
  q?: string;
  action?: string;
  resourceType?: string;
  from?: Date | null;
  to?: Date | null;
};

export async function listWorkspaceAuditLogs(params: WorkspaceAuditQuery) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const q = params.q?.trim();

  const where: Prisma.AuditLogWhereInput = {
    organizationId: params.organizationId,
    ...(params.action ? { action: { contains: params.action, mode: "insensitive" } } : {}),
    ...(params.resourceType ? { resourceType: params.resourceType } : {}),
    ...(params.from || params.to
      ? {
          createdAt: {
            ...(params.from ? { gte: params.from } : {}),
            ...(params.to ? { lte: params.to } : {}),
          },
        }
      : {}),
    ...(q
      ? {
          OR: [
            { action: { contains: q, mode: "insensitive" } },
            { resourceType: { contains: q, mode: "insensitive" } },
            { resourceId: { contains: q, mode: "insensitive" } },
            { user: { email: { contains: q, mode: "insensitive" } } },
            { user: { name: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    rows: rows.map((row) => ({
      id: row.id,
      action: row.action,
      resourceType: row.resourceType,
      resourceId: row.resourceId,
      metadata: row.metadata,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      createdAt: row.createdAt,
      user: row.user,
    })),
  };
}

export async function exportWorkspaceAuditLogsCsv(params: {
  organizationId: string;
  q?: string;
  action?: string;
  resourceType?: string;
  from?: Date | null;
  to?: Date | null;
  limit?: number;
}) {
  const result = await listWorkspaceAuditLogs({
    ...params,
    page: 1,
    pageSize: Math.min(1000, params.limit ?? 500),
  });

  const header = ["createdAt", "action", "actorEmail", "resourceType", "resourceId", "ipAddress"];
  const lines = [header.join(",")];
  for (const row of result.rows) {
    const values = [
      row.createdAt.toISOString(),
      row.action,
      row.user?.email ?? "",
      row.resourceType ?? "",
      row.resourceId ?? "",
      row.ipAddress ?? "",
    ].map((value) => `"${String(value).replaceAll('"', '""')}"`);
    lines.push(values.join(","));
  }
  return lines.join("\n");
}
