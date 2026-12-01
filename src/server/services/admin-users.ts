import type { PlatformRole, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";
import { getUsageSnapshot } from "@/server/services/usage";
import { PLATFORM_ROLE_RANK } from "@/lib/auth/platform-admin";

export async function searchPlatformUsers(params: {
  q?: string;
  page?: number;
  pageSize?: number;
  suspended?: boolean;
  platformRole?: PlatformRole;
}) {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const where: Prisma.UserWhereInput = {};

  if (params.q?.trim()) {
    const q = params.q.trim();
    where.OR = [
      { email: { contains: q, mode: "insensitive" } },
      { name: { contains: q, mode: "insensitive" } },
    ];
  }
  if (params.suspended === true) where.suspendedAt = { not: null };
  if (params.suspended === false) where.suspendedAt = null;
  if (params.platformRole) where.platformRole = params.platformRole;

  const [total, items] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        platformRole: true,
        suspendedAt: true,
        suspendedReason: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { members: true, sessions: true } },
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

export async function getPlatformUserDetail(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      members: {
        include: {
          organization: {
            include: {
              billing: true,
              _count: { select: { contacts: true, campaigns: true, members: true } },
            },
          },
        },
      },
      sessions: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          createdAt: true,
          expiresAt: true,
          ipAddress: true,
          userAgent: true,
          activeOrganizationId: true,
        },
      },
    },
  });
  if (!user) throw new NotFoundError("User not found");

  const usageByOrg = await Promise.all(
    user.members.map(async (membership) => ({
      organizationId: membership.organizationId,
      usage: await getUsageSnapshot(membership.organizationId),
    })),
  );

  return { user, usageByOrg };
}

export async function suspendUser(params: {
  actorId: string;
  userId: string;
  reason?: string;
}) {
  if (params.actorId === params.userId) {
    throw new ValidationError("You cannot suspend your own account");
  }
  const user = await prisma.user.findUnique({ where: { id: params.userId } });
  if (!user) throw new NotFoundError("User not found");
  if (user.platformRole === "super_admin") {
    throw new ForbiddenError("Cannot suspend a super admin");
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      suspendedAt: new Date(),
      suspendedReason: params.reason?.trim() || "Suspended by platform admin",
    },
  });

  // Invalidate sessions so suspended users are logged out.
  await prisma.session.deleteMany({ where: { userId: user.id } });

  await writeAuditLog({
    action: "platform.user.suspended",
    userId: params.actorId,
    resourceType: "user",
    resourceId: user.id,
    metadata: { reason: updated.suspendedReason, targetEmail: user.email },
  });

  return updated;
}

export async function reactivateUser(params: { actorId: string; userId: string }) {
  const user = await prisma.user.findUnique({ where: { id: params.userId } });
  if (!user) throw new NotFoundError("User not found");

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { suspendedAt: null, suspendedReason: null },
  });

  await writeAuditLog({
    action: "platform.user.reactivated",
    userId: params.actorId,
    resourceType: "user",
    resourceId: user.id,
    metadata: { targetEmail: user.email },
  });

  return updated;
}

export async function setUserPlatformRole(params: {
  actorId: string;
  actorRole: PlatformRole;
  userId: string;
  platformRole: PlatformRole;
}) {
  if (params.actorId === params.userId && params.platformRole === "none") {
    throw new ValidationError("You cannot remove your own platform role");
  }
  if (PLATFORM_ROLE_RANK[params.actorRole] < PLATFORM_ROLE_RANK.super_admin) {
    throw new ForbiddenError("Only super admins can change platform roles");
  }

  const user = await prisma.user.findUnique({ where: { id: params.userId } });
  if (!user) throw new NotFoundError("User not found");

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { platformRole: params.platformRole },
  });

  await writeAuditLog({
    action: "platform.user.role_changed",
    userId: params.actorId,
    resourceType: "user",
    resourceId: user.id,
    metadata: {
      from: user.platformRole,
      to: params.platformRole,
      targetEmail: user.email,
    },
  });

  return updated;
}

export async function setOrganizationMemberRole(params: {
  actorId: string;
  organizationId: string;
  userId: string;
  role: "owner" | "admin" | "member";
}) {
  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: params.organizationId,
        userId: params.userId,
      },
    },
  });
  if (!membership) throw new NotFoundError("Membership not found");

  const updated = await prisma.member.update({
    where: { id: membership.id },
    data: { role: params.role },
  });

  await writeAuditLog({
    action: "platform.membership.role_changed",
    userId: params.actorId,
    organizationId: params.organizationId,
    resourceType: "member",
    resourceId: membership.id,
    metadata: { from: membership.role, to: params.role, targetUserId: params.userId },
  });

  return updated;
}
