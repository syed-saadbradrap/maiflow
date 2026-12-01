import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";
import { getUsageSnapshot } from "@/server/services/usage";

export async function searchOrganizations(params: {
  q?: string;
  page?: number;
  pageSize?: number;
  status?: string;
}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const where: Prisma.OrganizationWhereInput = {};

  if (params.q?.trim()) {
    const q = params.q.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
    ];
  }
  if (params.status) where.status = params.status;

  const [total, items] = await Promise.all([
    prisma.organization.count({ where }),
    prisma.organization.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        billing: true,
        _count: {
          select: {
            members: true,
            contacts: true,
            campaigns: true,
            automations: true,
          },
        },
      },
    }),
  ]);

  return {
    items,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getOrganizationAdminDetail(organizationId: string) {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    include: {
      billing: { include: { planRef: true } },
      settings: true,
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              platformRole: true,
              suspendedAt: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      campaigns: {
        orderBy: { updatedAt: "desc" },
        take: 25,
        select: {
          id: true,
          name: true,
          status: true,
          emailsSent: true,
          emailsFailed: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      emailProviders: {
        select: {
          id: true,
          name: true,
          type: true,
          isActive: true,
          isDefault: true,
          lastTestedAt: true,
          lastError: true,
          rateLimitPerSecond: true,
          dailyLimit: true,
        },
      },
    },
  });
  if (!organization) throw new NotFoundError("Organization not found");

  const usage = await getUsageSnapshot(organizationId);
  return { organization, usage };
}

export async function suspendOrganization(params: {
  actorId: string;
  organizationId: string;
  reason?: string;
}) {
  const org = await prisma.organization.findUnique({ where: { id: params.organizationId } });
  if (!org) throw new NotFoundError("Organization not found");
  if (org.status === "suspended") {
    throw new ValidationError("Organization is already suspended");
  }

  const updated = await prisma.organization.update({
    where: { id: org.id },
    data: {
      status: "suspended",
      suspendedAt: new Date(),
      suspendedReason: params.reason?.trim() || "Suspended by platform admin",
    },
  });

  await writeAuditLog({
    action: "platform.organization.suspended",
    userId: params.actorId,
    organizationId: org.id,
    resourceType: "organization",
    resourceId: org.id,
    metadata: { reason: updated.suspendedReason, slug: org.slug },
  });

  return updated;
}

export async function reactivateOrganization(params: {
  actorId: string;
  organizationId: string;
}) {
  const org = await prisma.organization.findUnique({ where: { id: params.organizationId } });
  if (!org) throw new NotFoundError("Organization not found");

  const updated = await prisma.organization.update({
    where: { id: org.id },
    data: {
      status: "active",
      suspendedAt: null,
      suspendedReason: null,
    },
  });

  await writeAuditLog({
    action: "platform.organization.reactivated",
    userId: params.actorId,
    organizationId: org.id,
    resourceType: "organization",
    resourceId: org.id,
    metadata: { slug: org.slug },
  });

  return updated;
}
