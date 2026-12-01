"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  apiKeyCreateSchema,
  integrationSettingsSchema,
  webhookCreateSchema,
  webhookUpdateSchema,
} from "@/lib/validations/billing";
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
  rotateApiKey,
} from "@/server/services/api-keys";
import {
  createOutboundWebhook,
  deleteOutboundWebhook,
  listOutboundWebhooks,
  listWebhookDeliveries,
  updateOutboundWebhook,
} from "@/server/services/outbound-webhooks";
import {
  beginIntegrationOAuth,
  disconnectIntegration,
  listIntegrations,
  upsertIntegrationSettings,
} from "@/server/services/integrations";
import type { IntegrationProviderId } from "@/lib/integrations/catalog";

function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}

function revalidateDeveloper() {
  revalidatePath("/settings/api");
  revalidatePath("/settings/webhooks");
  revalidatePath("/integrations");
}

export async function listApiKeysAction() {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const keys = await listApiKeys(workspace.organizationId);
    return { ok: true as const, keys };
  } catch (error) {
    return actionError(error);
  }
}

export async function createApiKeyAction(raw: unknown) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const input = apiKeyCreateSchema.parse(raw);
    const result = await createApiKey({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      name: input.name,
      permissions: input.permissions,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    });
    revalidateDeveloper();
    return { ok: true as const, ...result };
  } catch (error) {
    return actionError(error);
  }
}

export async function revokeApiKeyAction(apiKeyId: string) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    await revokeApiKey({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      apiKeyId,
    });
    revalidateDeveloper();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function rotateApiKeyAction(apiKeyId: string) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const result = await rotateApiKey({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      apiKeyId,
    });
    revalidateDeveloper();
    return { ok: true as const, ...result };
  } catch (error) {
    return actionError(error);
  }
}

export async function listWebhooksAction() {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const webhooks = await listOutboundWebhooks(workspace.organizationId);
    return { ok: true as const, webhooks };
  } catch (error) {
    return actionError(error);
  }
}

export async function createWebhookAction(raw: unknown) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const input = webhookCreateSchema.parse(raw);
    const result = await createOutboundWebhook({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      name: input.name,
      url: input.url,
      events: input.events,
    });
    revalidateDeveloper();
    return { ok: true as const, ...result };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateWebhookAction(raw: unknown) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const input = webhookUpdateSchema.parse(raw);
    const webhook = await updateOutboundWebhook({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      webhookId: input.webhookId,
      name: input.name,
      url: input.url,
      events: input.events,
      status: input.status,
    });
    revalidateDeveloper();
    return { ok: true as const, webhook };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteWebhookAction(webhookId: string) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    await deleteOutboundWebhook({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      webhookId,
    });
    revalidateDeveloper();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function listWebhookDeliveriesAction(webhookId?: string) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const deliveries = await listWebhookDeliveries(workspace.organizationId, webhookId);
    return { ok: true as const, deliveries };
  } catch (error) {
    return actionError(error);
  }
}

export async function listIntegrationsAction() {
  try {
    const workspace = await requireWorkspaceSafe();
    const integrations = await listIntegrations(workspace.organizationId);
    return { ok: true as const, integrations };
  } catch (error) {
    return actionError(error);
  }
}

async function requireWorkspaceSafe() {
  return requireRole(["owner", "admin", "member"]);
}

export async function saveIntegrationSettingsAction(raw: unknown) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const input = integrationSettingsSchema.parse(raw);
    const record = await upsertIntegrationSettings({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      provider: input.provider,
      config: input.config,
    });
    revalidateDeveloper();
    return { ok: true as const, record };
  } catch (error) {
    return actionError(error);
  }
}

export async function connectIntegrationOAuthAction(provider: IntegrationProviderId) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const result = await beginIntegrationOAuth({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      provider,
    });
    return { ok: true as const, ...result };
  } catch (error) {
    return actionError(error);
  }
}

export async function disconnectIntegrationAction(provider: IntegrationProviderId) {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    await disconnectIntegration({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      provider,
    });
    revalidateDeveloper();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}
