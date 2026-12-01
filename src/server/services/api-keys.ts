import { createHash, randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, UnauthorizedError, ValidationError } from "@/lib/errors";
import {
  ALL_API_PERMISSIONS,
  hasPermission,
  normalizePermissions,
  type ApiPermission,
} from "@/lib/api/permissions";
import { writeAuditLog } from "@/server/audit";
import { assertFeatureEnabled } from "@/server/services/entitlements";

function hashApiKey(rawKey: string) {
  return createHash("sha256").update(rawKey).digest("hex");
}

function generateApiKey() {
  const secret = randomBytes(24).toString("base64url");
  const rawKey = `mf_live_${secret}`;
  const keyPrefix = rawKey.slice(0, 12);
  return { rawKey, keyPrefix, keyHash: hashApiKey(rawKey) };
}

export async function listApiKeys(organizationId: string) {
  return prisma.apiKey.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      permissions: true,
      lastUsedAt: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
      updatedAt: true,
      createdById: true,
    },
  });
}

export async function createApiKey(params: {
  organizationId: string;
  userId: string;
  name: string;
  permissions?: string[];
  expiresAt?: Date | null;
}) {
  await assertFeatureEnabled(params.organizationId, "api_access");
  const name = params.name.trim();
  if (!name) throw new ValidationError("API key name is required");

  const permissions = normalizePermissions(params.permissions?.length ? params.permissions : ALL_API_PERMISSIONS);
  if (permissions.length === 0) {
    throw new ValidationError("Select at least one permission");
  }

  const generated = generateApiKey();
  const record = await prisma.apiKey.create({
    data: {
      organizationId: params.organizationId,
      name,
      keyPrefix: generated.keyPrefix,
      keyHash: generated.keyHash,
      permissions: permissions as Prisma.InputJsonValue,
      expiresAt: params.expiresAt ?? null,
      createdById: params.userId,
    },
  });

  await writeAuditLog({
    action: "api_key.created",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "api_key",
    resourceId: record.id,
    metadata: { name, permissions },
  });

  return {
    key: {
      id: record.id,
      name: record.name,
      keyPrefix: record.keyPrefix,
      permissions,
      expiresAt: record.expiresAt,
      createdAt: record.createdAt,
    },
    rawKey: generated.rawKey,
  };
}

export async function revokeApiKey(params: {
  organizationId: string;
  userId: string;
  apiKeyId: string;
}) {
  const existing = await prisma.apiKey.findFirst({
    where: { id: params.apiKeyId, organizationId: params.organizationId },
  });
  if (!existing) throw new NotFoundError("API key not found");

  const updated = await prisma.apiKey.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() },
  });

  await writeAuditLog({
    action: "api_key.revoked",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "api_key",
    resourceId: updated.id,
  });

  return updated;
}

export async function rotateApiKey(params: {
  organizationId: string;
  userId: string;
  apiKeyId: string;
}) {
  const existing = await prisma.apiKey.findFirst({
    where: { id: params.apiKeyId, organizationId: params.organizationId, revokedAt: null },
  });
  if (!existing) throw new NotFoundError("API key not found");

  const generated = generateApiKey();
  const updated = await prisma.apiKey.update({
    where: { id: existing.id },
    data: {
      keyPrefix: generated.keyPrefix,
      keyHash: generated.keyHash,
      lastUsedAt: null,
    },
  });

  await writeAuditLog({
    action: "api_key.rotated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "api_key",
    resourceId: updated.id,
  });

  return {
    key: {
      id: updated.id,
      name: updated.name,
      keyPrefix: updated.keyPrefix,
      permissions: normalizePermissions(updated.permissions),
      expiresAt: updated.expiresAt,
      createdAt: updated.createdAt,
    },
    rawKey: generated.rawKey,
  };
}

export type AuthenticatedApiKey = {
  id: string;
  organizationId: string;
  permissions: ApiPermission[];
  name: string;
};

export async function authenticateApiKey(rawKey: string | null | undefined): Promise<AuthenticatedApiKey> {
  if (!rawKey?.startsWith("mf_live_")) {
    throw new UnauthorizedError("Invalid API key");
  }

  const keyHash = hashApiKey(rawKey);
  const record = await prisma.apiKey.findUnique({ where: { keyHash } });
  if (!record || record.revokedAt) {
    throw new UnauthorizedError("Invalid API key");
  }
  if (record.expiresAt && record.expiresAt.getTime() < Date.now()) {
    throw new UnauthorizedError("API key expired");
  }

  await prisma.apiKey.update({
    where: { id: record.id },
    data: { lastUsedAt: new Date() },
  });

  return {
    id: record.id,
    organizationId: record.organizationId,
    permissions: normalizePermissions(record.permissions),
    name: record.name,
  };
}

export function requireApiPermission(auth: AuthenticatedApiKey, permission: ApiPermission) {
  if (!hasPermission(auth.permissions, permission)) {
    throw new UnauthorizedError(`API key missing permission: ${permission}`);
  }
}
