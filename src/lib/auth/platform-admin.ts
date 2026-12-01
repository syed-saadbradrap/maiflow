import { PlatformRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";
import { requireSession } from "@/lib/auth/session";

export const PLATFORM_ROLE_RANK: Record<PlatformRole, number> = {
  none: 0,
  support: 10,
  admin: 20,
  super_admin: 30,
};

export type PlatformPermission =
  | "dashboard:read"
  | "users:read"
  | "users:write"
  | "users:roles"
  | "organizations:read"
  | "organizations:write"
  | "plans:read"
  | "plans:write"
  | "infrastructure:read"
  | "infrastructure:write"
  | "compliance:read"
  | "compliance:write"
  | "system:read"
  | "system:write"
  | "audit:read";

const ROLE_PERMISSIONS: Record<PlatformRole, PlatformPermission[]> = {
  none: [],
  support: [
    "dashboard:read",
    "users:read",
    "organizations:read",
    "plans:read",
    "infrastructure:read",
    "compliance:read",
    "system:read",
    "audit:read",
  ],
  admin: [
    "dashboard:read",
    "users:read",
    "users:write",
    "organizations:read",
    "organizations:write",
    "plans:read",
    "plans:write",
    "infrastructure:read",
    "infrastructure:write",
    "compliance:read",
    "compliance:write",
    "system:read",
    "audit:read",
  ],
  super_admin: [
    "dashboard:read",
    "users:read",
    "users:write",
    "users:roles",
    "organizations:read",
    "organizations:write",
    "plans:read",
    "plans:write",
    "infrastructure:read",
    "infrastructure:write",
    "compliance:read",
    "compliance:write",
    "system:read",
    "system:write",
    "audit:read",
  ],
};

export function parsePlatformAdminEmails() {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function hasMinPlatformRole(role: PlatformRole, minimum: PlatformRole) {
  return PLATFORM_ROLE_RANK[role] >= PLATFORM_ROLE_RANK[minimum];
}

export function hasPlatformPermission(role: PlatformRole, permission: PlatformPermission) {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export async function syncPlatformAdminsFromEnv() {
  const emails = parsePlatformAdminEmails();
  if (emails.length === 0) return { updated: 0 };

  const result = await prisma.user.updateMany({
    where: {
      email: { in: emails },
      platformRole: { not: "super_admin" },
    },
    data: { platformRole: "super_admin" },
  });
  return { updated: result.count };
}

export type PlatformAdminContext = {
  session: Awaited<ReturnType<typeof requireSession>>;
  userId: string;
  email: string;
  platformRole: PlatformRole;
};

export async function requirePlatformAdmin(
  minimum: PlatformRole = "support",
): Promise<PlatformAdminContext> {
  const session = await requireSession();
  await syncPlatformAdminsFromEnv();

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      email: true,
      platformRole: true,
      suspendedAt: true,
    },
  });

  if (!user) throw new UnauthorizedError();
  if (user.suspendedAt) {
    throw new ForbiddenError("Your account is suspended");
  }

  // Env allow-list elevates even if DB write lagged.
  const envAdmin = parsePlatformAdminEmails().includes(user.email.toLowerCase());
  const role = envAdmin && user.platformRole === "none" ? "super_admin" : user.platformRole;

  if (!hasMinPlatformRole(role, minimum)) {
    throw new ForbiddenError("Platform admin access required");
  }

  if (envAdmin && user.platformRole !== "super_admin") {
    await prisma.user.update({
      where: { id: user.id },
      data: { platformRole: "super_admin" },
    });
  }

  return {
    session,
    userId: user.id,
    email: user.email,
    platformRole: envAdmin ? "super_admin" : role,
  };
}

export async function requirePlatformPermission(permission: PlatformPermission) {
  const admin = await requirePlatformAdmin("support");
  if (!hasPlatformPermission(admin.platformRole, permission)) {
    throw new ForbiddenError(`Missing platform permission: ${permission}`);
  }
  return admin;
}
