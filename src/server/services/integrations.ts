import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import {
  ConfigurationError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { encryptSecret, decryptSecret } from "@/lib/crypto/secrets";
import {
  getIntegrationCatalogItem,
  INTEGRATION_CATALOG,
  missingIntegrationEnv,
  type IntegrationProviderId,
} from "@/lib/integrations/catalog";
import { appBaseUrl } from "@/lib/billing/stripe";
import { assertFeatureEnabled } from "@/server/services/entitlements";
import { writeAuditLog } from "@/server/audit";
import { randomBytes } from "node:crypto";

export async function listIntegrations(organizationId: string) {
  const records = await prisma.integration.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
  });

  return INTEGRATION_CATALOG.map((item) => {
    const record = records.find((row) => row.provider === item.id) ?? null;
    const missingEnv = missingIntegrationEnv(item);
    return {
      catalog: item,
      configured: Boolean(record && record.status === "connected"),
      missingEnv,
      record: record
        ? {
            id: record.id,
            status: record.status,
            authType: record.authType,
            externalAccountId: record.externalAccountId,
            externalAccountLabel: record.externalAccountLabel,
            lastSyncAt: record.lastSyncAt,
            lastError: record.lastError,
            connectedAt: record.connectedAt,
            scopes: record.scopes,
            config: record.config,
          }
        : null,
    };
  });
}

export async function upsertIntegrationSettings(params: {
  organizationId: string;
  userId: string;
  provider: IntegrationProviderId;
  config: Record<string, unknown>;
}) {
  await assertFeatureEnabled(params.organizationId, "integrations");
  const catalog = getIntegrationCatalogItem(params.provider);
  if (!catalog) throw new NotFoundError("Unknown integration provider");

  for (const field of catalog.settingsFields) {
    if (field.required && !params.config[field.key]) {
      throw new ValidationError(`${field.label} is required`);
    }
  }

  const existing = await prisma.integration.findFirst({
    where: {
      organizationId: params.organizationId,
      provider: params.provider,
      name: catalog.name,
    },
  });

  const data = {
    organizationId: params.organizationId,
    provider: params.provider,
    name: catalog.name,
    authType: catalog.authType,
    config: params.config as Prisma.InputJsonValue,
    status: existing?.status === "connected" ? existing.status : "configured",
  };

  const record = existing
    ? await prisma.integration.update({ where: { id: existing.id }, data })
    : await prisma.integration.create({ data });

  await writeAuditLog({
    action: "integration.settings_saved",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "integration",
    resourceId: record.id,
    metadata: { provider: params.provider },
  });

  return record;
}

export async function beginIntegrationOAuth(params: {
  organizationId: string;
  userId: string;
  provider: IntegrationProviderId;
}) {
  await assertFeatureEnabled(params.organizationId, "integrations");
  const catalog = getIntegrationCatalogItem(params.provider);
  if (!catalog) throw new NotFoundError("Unknown integration provider");
  if (catalog.authType !== "oauth") {
    throw new ValidationError("This integration does not use OAuth");
  }

  const missing = missingIntegrationEnv(catalog);
  if (missing.length) {
    throw new ConfigurationError(
      `Missing OAuth credentials for ${catalog.name}. Configure: ${missing.join(", ")}`,
      { required: missing, docs: catalog.docsPath },
    );
  }

  const state = randomBytes(16).toString("hex");
  const redirectUri = `${appBaseUrl()}/api/integrations/oauth/callback`;

  let authorizeUrl = "";
  if (params.provider === "shopify") {
    const config = await prisma.integration.findFirst({
      where: { organizationId: params.organizationId, provider: "shopify" },
    });
    const shopDomain =
      config?.config && typeof config.config === "object" && !Array.isArray(config.config)
        ? String((config.config as Record<string, unknown>).shopDomain || "")
        : "";
    if (!shopDomain) {
      throw new ValidationError("Save the Shopify shop domain before connecting OAuth");
    }
    const scopes = process.env.SHOPIFY_SCOPES || catalog.scopes.join(",");
    authorizeUrl = `https://${shopDomain}/admin/oauth/authorize?client_id=${encodeURIComponent(
      process.env.SHOPIFY_CLIENT_ID!,
    )}&scope=${encodeURIComponent(scopes)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`;
  } else if (params.provider === "google_sheets") {
    const scopes = catalog.scopes.join(" ");
    authorizeUrl =
      `https://accounts.google.com/o/oauth2/v2/auth?response_type=code` +
      `&client_id=${encodeURIComponent(process.env.GOOGLE_CLIENT_ID!)}` +
      `&redirect_uri=${encodeURIComponent(process.env.GOOGLE_OAUTH_REDIRECT_URI || redirectUri)}` +
      `&scope=${encodeURIComponent(scopes)}` +
      `&access_type=offline&prompt=consent&state=${state}`;
  } else if (params.provider === "woocommerce" || params.provider === "wordpress") {
    throw new ConfigurationError(
      `${catalog.name} OAuth app credentials are configured, but provider-specific authorize URL wiring still needs store/site settings. See ${catalog.docsPath}.`,
      { docs: catalog.docsPath },
    );
  }

  const credentials = encryptSecret(
    JSON.stringify({
      state,
      provider: params.provider,
      organizationId: params.organizationId,
      userId: params.userId,
      createdAt: new Date().toISOString(),
    }),
  );

  const catalogName = catalog.name;
  const existing = await prisma.integration.findFirst({
    where: {
      organizationId: params.organizationId,
      provider: params.provider,
      name: catalogName,
    },
  });

  const record = existing
    ? await prisma.integration.update({
        where: { id: existing.id },
        data: {
          credentialsEncrypted: credentials,
          status: "pending_oauth",
          lastError: null,
          scopes: catalog.scopes as Prisma.InputJsonValue,
        },
      })
    : await prisma.integration.create({
        data: {
          organizationId: params.organizationId,
          provider: params.provider,
          name: catalogName,
          authType: "oauth",
          credentialsEncrypted: credentials,
          status: "pending_oauth",
          scopes: catalog.scopes as Prisma.InputJsonValue,
        },
      });

  return { authorizeUrl, integrationId: record.id, state };
}

export async function completeIntegrationOAuth(params: {
  state: string;
  code: string;
}) {
  const pending = await prisma.integration.findMany({
    where: { status: "pending_oauth" },
    take: 100,
  });

  let matched: (typeof pending)[number] | null = null;
  let payload: {
    state: string;
    provider: string;
    organizationId: string;
    userId: string;
  } | null = null;

  for (const row of pending) {
    if (!row.credentialsEncrypted) continue;
    try {
      const parsed = JSON.parse(decryptSecret(row.credentialsEncrypted)) as {
        state: string;
        provider: string;
        organizationId: string;
        userId: string;
      };
      if (parsed.state === params.state) {
        matched = row;
        payload = parsed;
        break;
      }
    } catch {
      // ignore decrypt mismatches
    }
  }

  if (!matched || !payload) {
    throw new ValidationError("OAuth state is invalid or expired");
  }

  // Store authorization code encrypted — exchange for tokens when provider credentials are fully wired.
  const tokenPayload = encryptSecret(
    JSON.stringify({
      code: params.code,
      connectedAt: new Date().toISOString(),
      note: "Authorization code captured. Exchange for access tokens using provider credentials.",
    }),
  );

  const updated = await prisma.integration.update({
    where: { id: matched.id },
    data: {
      status: "connected",
      credentialsEncrypted: tokenPayload,
      connectedAt: new Date(),
      lastError: null,
      externalAccountLabel: payload.provider,
    },
  });

  await writeAuditLog({
    action: "integration.oauth_connected",
    organizationId: payload.organizationId,
    userId: payload.userId,
    resourceType: "integration",
    resourceId: updated.id,
    metadata: { provider: payload.provider },
  });

  return updated;
}

export async function disconnectIntegration(params: {
  organizationId: string;
  userId: string;
  provider: IntegrationProviderId;
}) {
  const existing = await prisma.integration.findFirst({
    where: { organizationId: params.organizationId, provider: params.provider },
  });
  if (!existing) throw new NotFoundError("Integration not found");

  const updated = await prisma.integration.update({
    where: { id: existing.id },
    data: {
      status: "disconnected",
      credentialsEncrypted: null,
      connectedAt: null,
      lastError: null,
    },
  });

  await writeAuditLog({
    action: "integration.disconnected",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "integration",
    resourceId: updated.id,
  });

  return updated;
}
