import type { EmailProviderType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { encryptSecret } from "@/lib/crypto/secrets";
import { createEmailProvider } from "@/lib/email/providers";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";
import {
  providerConfigSchema,
  sesSecretsSchema,
  smtpSecretsSchema,
} from "@/lib/validations/campaigns";

function sanitizeProvider<T extends { secretsEncrypted?: string | null }>(provider: T) {
  const { secretsEncrypted, ...rest } = provider;
  void secretsEncrypted;
  return rest;
}

export async function listEmailProviders(organizationId: string) {
  const providers = await prisma.emailProviderConfig.findMany({
    where: { organizationId },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
  return providers.map(sanitizeProvider);
}

export async function getEmailProvider(organizationId: string, providerId: string) {
  const provider = await prisma.emailProviderConfig.findFirst({
    where: { id: providerId, organizationId },
  });
  if (!provider) throw new NotFoundError("Email provider not found");
  return sanitizeProvider(provider);
}

export async function ensureDevelopmentProvider(organizationId: string) {
  const existing = await prisma.emailProviderConfig.findFirst({
    where: { organizationId, type: "development" },
  });
  if (existing) return sanitizeProvider(existing);

  // Never steal default from an existing live provider (SMTP/SES).
  const hasDefault = await prisma.emailProviderConfig.findFirst({
    where: { organizationId, isDefault: true },
    select: { id: true },
  });

  const created = await prisma.emailProviderConfig.create({
    data: {
      organizationId,
      type: "development",
      name: "Development outbox",
      isDefault: !hasDefault,
      isActive: true,
      config: { description: "Stores emails locally for testing" },
      rateLimitPerSecond: 50,
    },
  });
  return sanitizeProvider(created);
}

export async function upsertEmailProvider(params: {
  organizationId: string;
  userId: string;
  providerId?: string;
  input: unknown;
}) {
  const parsed = providerConfigSchema.parse(params.input);

  let secretsEncrypted: string | undefined;
  if (parsed.type === "smtp" && parsed.secrets) {
    const secrets = smtpSecretsSchema.parse(parsed.secrets);
    secretsEncrypted = encryptSecret(JSON.stringify(secrets));
  }
  if (parsed.type === "ses" && parsed.secrets) {
    const secrets = sesSecretsSchema.parse(parsed.secrets);
    secretsEncrypted = encryptSecret(JSON.stringify(secrets));
  }
  if (parsed.type !== "development" && !params.providerId && !secretsEncrypted) {
    throw new ValidationError("Provider secrets are required");
  }

  if (parsed.isDefault) {
    await prisma.emailProviderConfig.updateMany({
      where: { organizationId: params.organizationId, isDefault: true },
      data: { isDefault: false },
    });
  }

  if (params.providerId) {
    const existing = await prisma.emailProviderConfig.findFirst({
      where: { id: params.providerId, organizationId: params.organizationId },
    });
    if (!existing) throw new NotFoundError("Email provider not found");

    const updated = await prisma.emailProviderConfig.update({
      where: { id: params.providerId },
      data: {
        name: parsed.name,
        type: parsed.type as EmailProviderType,
        isDefault: parsed.isDefault,
        isActive: parsed.isActive,
        rateLimitPerSecond: parsed.rateLimitPerSecond,
        dailyLimit: parsed.dailyLimit ?? null,
        config: parsed.config as Prisma.InputJsonValue,
        ...(secretsEncrypted ? { secretsEncrypted } : {}),
      },
    });

    await writeAuditLog({
      action: "email_provider.updated",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "email_provider",
      resourceId: updated.id,
    });

    return sanitizeProvider(updated);
  }

  const created = await prisma.emailProviderConfig.create({
    data: {
      organizationId: params.organizationId,
      name: parsed.name,
      type: parsed.type as EmailProviderType,
      isDefault: parsed.isDefault,
      isActive: parsed.isActive,
      rateLimitPerSecond: parsed.rateLimitPerSecond,
      dailyLimit: parsed.dailyLimit ?? null,
      config: parsed.config as Prisma.InputJsonValue,
      secretsEncrypted: secretsEncrypted ?? null,
    },
  });

  await writeAuditLog({
    action: "email_provider.created",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "email_provider",
    resourceId: created.id,
  });

  return sanitizeProvider(created);
}

export async function deleteEmailProvider(params: {
  organizationId: string;
  userId: string;
  providerId: string;
}) {
  const existing = await prisma.emailProviderConfig.findFirst({
    where: { id: params.providerId, organizationId: params.organizationId },
  });
  if (!existing) throw new NotFoundError("Email provider not found");
  if (existing.type === "development") {
    throw new ValidationError("The development provider cannot be deleted");
  }

  await prisma.emailProviderConfig.delete({ where: { id: params.providerId } });
  await writeAuditLog({
    action: "email_provider.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "email_provider",
    resourceId: params.providerId,
  });
}

export async function testEmailProvider(params: {
  organizationId: string;
  providerId: string;
}) {
  const provider = await prisma.emailProviderConfig.findFirst({
    where: { id: params.providerId, organizationId: params.organizationId },
  });
  if (!provider) throw new NotFoundError("Email provider not found");

  const allowLiveSending = process.env.ENABLE_EMAIL_SENDING === "true" || provider.type === "development";
  const client = createEmailProvider({
    organizationId: params.organizationId,
    type: provider.type,
    secretsEncrypted: provider.secretsEncrypted,
    allowLiveSending,
  });

  const result = await client.testConnection();
  await prisma.emailProviderConfig.update({
    where: { id: provider.id },
    data: {
      lastTestedAt: new Date(),
      lastError: result.ok ? null : result.message,
    },
  });
  return result;
}

export async function countProviderSendsToday(organizationId: string, providerConfigId: string) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return prisma.campaignRecipient.count({
    where: {
      organizationId,
      status: "sent",
      sentAt: { gte: start },
      campaign: { providerConfigId },
    },
  });
}

export async function assertProviderDailyCapacity(params: {
  organizationId: string;
  providerConfigId: string;
  dailyLimit: number | null | undefined;
  requestedCount: number;
}) {
  if (!params.dailyLimit || params.dailyLimit <= 0) return;
  const sentToday = await countProviderSendsToday(params.organizationId, params.providerConfigId);
  const remaining = Math.max(0, params.dailyLimit - sentToday);
  if (remaining <= 0) {
    throw new ValidationError(
      `Daily send limit reached for this provider (${params.dailyLimit}/day). Try again tomorrow or raise the provider daily limit.`,
    );
  }
  if (params.requestedCount > remaining) {
    throw new ValidationError(
      `This send needs ${params.requestedCount} recipients but only ${remaining} remain under today's provider limit (${params.dailyLimit}/day).`,
    );
  }
}

export async function resolveProviderForSend(params: {
  organizationId: string;
  providerConfigId?: string | null;
}) {
  await ensureDevelopmentProvider(params.organizationId);

  const provider = params.providerConfigId
    ? await prisma.emailProviderConfig.findFirst({
        where: {
          id: params.providerConfigId,
          organizationId: params.organizationId,
          isActive: true,
        },
      })
    : await prisma.emailProviderConfig.findFirst({
        where: { organizationId: params.organizationId, isActive: true, isDefault: true },
      });

  if (!provider) {
    throw new ValidationError("No active email provider configured");
  }

  const allowLiveSending = process.env.ENABLE_EMAIL_SENDING === "true" || provider.type === "development";
  if (!allowLiveSending && provider.type !== "development") {
    throw new ValidationError(
      "ENABLE_EMAIL_SENDING is false. Use the development provider or enable live sending explicitly.",
    );
  }

  return provider;
}
