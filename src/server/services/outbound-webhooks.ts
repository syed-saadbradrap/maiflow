import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { decryptSecret, encryptSecret } from "@/lib/crypto/secrets";
import { assertSafeOutboundWebhookUrl } from "@/lib/security/url-policy";
import {
  isOutboundWebhookEvent,
  OUTBOUND_WEBHOOK_EVENTS,
  type OutboundWebhookEvent,
} from "@/lib/webhooks/events";
import { buildWebhookSignatureHeader } from "@/lib/webhooks/signature";
import { assertFeatureEnabled } from "@/server/services/entitlements";
import { writeAuditLog } from "@/server/audit";
import { enqueueJob, QUEUE_NAMES } from "@/lib/queue";
import { createLogger } from "@/lib/logger";

const log = createLogger("outbound-webhooks");
const MAX_ATTEMPTS = 5;

function normalizeEvents(events: unknown): OutboundWebhookEvent[] {
  if (!Array.isArray(events)) return [];
  return events.filter((event): event is OutboundWebhookEvent => typeof event === "string" && isOutboundWebhookEvent(event));
}

export async function listOutboundWebhooks(organizationId: string) {
  return prisma.outboundWebhook.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    include: {
      deliveries: {
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
  });
}

export async function createOutboundWebhook(params: {
  organizationId: string;
  userId: string;
  name: string;
  url: string;
  events: string[];
}) {
  await assertFeatureEnabled(params.organizationId, "webhooks");
  const name = params.name.trim();
  if (!name) throw new ValidationError("Webhook name is required");
  const url = assertSafeOutboundWebhookUrl(params.url);
  const events = normalizeEvents(params.events);
  if (events.length === 0) {
    throw new ValidationError(`Select at least one event: ${OUTBOUND_WEBHOOK_EVENTS.join(", ")}`);
  }

  const secret = randomBytes(24).toString("hex");
  const webhook = await prisma.outboundWebhook.create({
    data: {
      organizationId: params.organizationId,
      name,
      url,
      secretEncrypted: encryptSecret(secret),
      events: events as Prisma.InputJsonValue,
      createdById: params.userId,
      status: "active",
    },
  });

  await writeAuditLog({
    action: "webhook.created",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "outbound_webhook",
    resourceId: webhook.id,
  });

  return { webhook, secret };
}

export async function updateOutboundWebhook(params: {
  organizationId: string;
  userId: string;
  webhookId: string;
  name?: string;
  url?: string;
  events?: string[];
  status?: "active" | "paused" | "disabled";
}) {
  const existing = await prisma.outboundWebhook.findFirst({
    where: { id: params.webhookId, organizationId: params.organizationId },
  });
  if (!existing) throw new NotFoundError("Webhook not found");

  const events = params.events ? normalizeEvents(params.events) : undefined;
  if (events && events.length === 0) {
    throw new ValidationError("Select at least one event");
  }

  const url = params.url !== undefined ? assertSafeOutboundWebhookUrl(params.url) : undefined;

  return prisma.outboundWebhook.update({
    where: { id: existing.id },
    data: {
      name: params.name?.trim(),
      url,
      events: events as Prisma.InputJsonValue | undefined,
      status: params.status,
      failureCount: params.status === "active" ? 0 : undefined,
      lastError: params.status === "active" ? null : undefined,
    },
  });
}

export async function deleteOutboundWebhook(params: {
  organizationId: string;
  userId: string;
  webhookId: string;
}) {
  const existing = await prisma.outboundWebhook.findFirst({
    where: { id: params.webhookId, organizationId: params.organizationId },
  });
  if (!existing) throw new NotFoundError("Webhook not found");
  await prisma.outboundWebhook.delete({ where: { id: existing.id } });
  await writeAuditLog({
    action: "webhook.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "outbound_webhook",
    resourceId: existing.id,
  });
}

export async function listWebhookDeliveries(organizationId: string, webhookId?: string) {
  return prisma.outboundWebhookDelivery.findMany({
    where: {
      organizationId,
      ...(webhookId ? { webhookId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

export async function dispatchOutboundWebhookEvent(params: {
  organizationId: string;
  eventType: OutboundWebhookEvent;
  data: Record<string, unknown>;
}) {
  const webhooks = await prisma.outboundWebhook.findMany({
    where: { organizationId: params.organizationId, status: "active" },
  });

  const payloadBase = {
    id: randomBytes(12).toString("hex"),
    type: params.eventType,
    createdAt: new Date().toISOString(),
    data: params.data,
  };

  for (const webhook of webhooks) {
    const events = normalizeEvents(webhook.events);
    if (!events.includes(params.eventType)) continue;

    const delivery = await prisma.outboundWebhookDelivery.create({
      data: {
        organizationId: params.organizationId,
        webhookId: webhook.id,
        eventType: params.eventType,
        payload: payloadBase as Prisma.InputJsonValue,
        status: "pending",
        nextRetryAt: new Date(),
      },
    });

    try {
      await enqueueJob(
        QUEUE_NAMES.outboundWebhook,
        "deliver",
        { deliveryId: delivery.id, organizationId: params.organizationId },
        { jobId: `webhook-delivery-${delivery.id}` },
      );
    } catch (error) {
      log.warn({ err: error, deliveryId: delivery.id }, "Queue unavailable; delivering inline");
      await deliverOutboundWebhook(delivery.id);
    }
  }
}

function nextRetryDelayMs(attempts: number) {
  return Math.min(60_000 * 2 ** Math.max(0, attempts - 1), 60 * 60 * 1000);
}

export async function deliverOutboundWebhook(deliveryId: string) {
  const delivery = await prisma.outboundWebhookDelivery.findUnique({
    where: { id: deliveryId },
    include: { webhook: true },
  });
  if (!delivery) return { ok: false as const, reason: "missing" };
  if (delivery.status === "delivered" || delivery.status === "abandoned") {
    return { ok: true as const, status: delivery.status };
  }

  const secret = decryptSecret(delivery.webhook.secretEncrypted);
  const body = JSON.stringify(delivery.payload);
  const { header } = buildWebhookSignatureHeader(secret, body);

  try {
    const response = await fetch(delivery.webhook.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-mailflow-signature": header,
        "x-mailflow-event": delivery.eventType,
        "user-agent": "MailFlow-Webhooks/1.0",
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });

    if (response.ok) {
      await prisma.$transaction([
        prisma.outboundWebhookDelivery.update({
          where: { id: delivery.id },
          data: {
            status: "delivered",
            attempts: { increment: 1 },
            responseCode: response.status,
            lastError: null,
            deliveredAt: new Date(),
            nextRetryAt: null,
          },
        }),
        prisma.outboundWebhook.update({
          where: { id: delivery.webhookId },
          data: {
            failureCount: 0,
            lastError: null,
            lastDeliveredAt: new Date(),
          },
        }),
      ]);
      return { ok: true as const, status: "delivered" as const };
    }

    const errorText = `HTTP ${response.status}`;
    return markDeliveryFailure(delivery, errorText, response.status);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Delivery failed";
    return markDeliveryFailure(delivery, message);
  }
}

async function markDeliveryFailure(
  delivery: {
    id: string;
    attempts: number;
    webhookId: string;
    organizationId: string;
  },
  errorMessage: string,
  responseCode?: number,
) {
  const attempts = delivery.attempts + 1;
  const abandoned = attempts >= MAX_ATTEMPTS;
  const nextRetryAt = abandoned ? null : new Date(Date.now() + nextRetryDelayMs(attempts));

  await prisma.$transaction([
    prisma.outboundWebhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: abandoned ? "abandoned" : "pending",
        attempts,
        responseCode: responseCode ?? null,
        lastError: errorMessage,
        nextRetryAt,
      },
    }),
    prisma.outboundWebhook.update({
      where: { id: delivery.webhookId },
      data: {
        failureCount: { increment: 1 },
        lastError: errorMessage,
        status: abandoned ? "paused" : undefined,
      },
    }),
  ]);

  if (!abandoned) {
    try {
      await enqueueJob(
        QUEUE_NAMES.outboundWebhook,
        "deliver",
        { deliveryId: delivery.id, organizationId: delivery.organizationId },
        {
          delay: nextRetryDelayMs(attempts),
          jobId: `webhook-delivery-${delivery.id}-retry-${attempts}`,
        },
      );
    } catch {
      // Caller/tests can invoke processDueWebhookDeliveries.
    }
  }

  return { ok: false as const, status: abandoned ? "abandoned" : "pending", errorMessage };
}

export async function processDueWebhookDeliveries(limit = 50) {
  const due = await prisma.outboundWebhookDelivery.findMany({
    where: {
      status: "pending",
      OR: [{ nextRetryAt: null }, { nextRetryAt: { lte: new Date() } }],
    },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  const results = [];
  for (const delivery of due) {
    results.push(await deliverOutboundWebhook(delivery.id));
  }
  return results;
}

/** Test helper: deliver without network by injecting fetch behavior via dependency is not needed; unit tests cover signature + retry math. */
export function webhookRetryDelayMsForAttempt(attempts: number) {
  return nextRetryDelayMs(attempts);
}
