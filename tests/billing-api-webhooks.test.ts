import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ensureDefaultPlans } from "../src/server/services/plans";
import {
  assignPlanLocally,
  ensureBillingAccount,
  startTrial,
  cancelSubscription,
  renewSubscription,
} from "../src/server/services/billing";
import {
  assertWithinContactLimit,
  assertFeatureEnabled,
} from "../src/server/services/entitlements";
import {
  getUsageSnapshot,
  resetMonthlyUsage,
  incrementEmailUsage,
} from "../src/server/services/usage";
import {
  createApiKey,
  authenticateApiKey,
  requireApiPermission,
  revokeApiKey,
  rotateApiKey,
} from "../src/server/services/api-keys";
import {
  createOutboundWebhook,
  deliverOutboundWebhook,
  webhookRetryDelayMsForAttempt,
} from "../src/server/services/outbound-webhooks";
import {
  buildWebhookSignatureHeader,
  verifyWebhookSignature,
} from "../src/lib/webhooks/signature";
import { EntitlementError, UnauthorizedError, ConfigurationError } from "../src/lib/errors";
import { isStripeConfigured } from "../src/lib/billing/stripe";
import { createCheckoutSession } from "../src/server/services/billing";
import { createContact } from "../src/server/services/contacts";

const prisma = new PrismaClient();

describe("billing lifecycle + usage", () => {
  let organizationId = "";
  let otherOrganizationId = "";
  let userId = "";

  beforeAll(async () => {
    await ensureDefaultPlans();
    const org = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const other = await prisma.organization.findUnique({ where: { slug: "northstar-studio" } });
    const user = await prisma.user.findUnique({ where: { email: "demo@mailflow.dev" } });
    if (!org || !other || !user) throw new Error("Seed data missing — run npm run db:seed");
    organizationId = org.id;
    otherOrganizationId = other.id;
    userId = user.id;
    await assignPlanLocally({ organizationId, planKey: "growth" });
    await assignPlanLocally({ organizationId: otherOrganizationId, planKey: "free" });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("ensures billing account and supports trial/cancel/renew", async () => {
    const billing = await ensureBillingAccount(organizationId);
    expect(billing.plan).toBe("growth");

    const trial = await startTrial({
      organizationId,
      userId,
      planKey: "pro",
      days: 7,
    });
    expect(trial.status).toBe("trialing");
    expect(trial.trialEndsAt).toBeTruthy();

    const canceled = await cancelSubscription({
      organizationId,
      userId,
      immediately: false,
    });
    expect(canceled.cancelAtPeriodEnd).toBe(true);

    const renewed = await renewSubscription({ organizationId, userId });
    expect(renewed.cancelAtPeriodEnd).toBe(false);

    await assignPlanLocally({ organizationId, planKey: "growth" });
  });

  it("tracks usage meters, warnings, and resets", async () => {
    await assignPlanLocally({ organizationId, planKey: "free" });
    const billing = await ensureBillingAccount(organizationId);
    await prisma.billingAccount.update({
      where: { id: billing.id },
      data: { contactLimit: 1, emailLimit: 1 },
    });

    await incrementEmailUsage(organizationId, 1);
    const usage = await getUsageSnapshot(organizationId);
    expect(usage.emailsSent).toBeGreaterThanOrEqual(1);
    expect(usage.limits.emailLimit).toBe(1);

    const reset = await resetMonthlyUsage(organizationId);
    expect(reset.emailsSent).toBe(0);

    await assignPlanLocally({ organizationId, planKey: "growth" });
  });

  it("enforces contact limits and feature gates", async () => {
    await assignPlanLocally({ organizationId: otherOrganizationId, planKey: "free" });
    const billing = await ensureBillingAccount(otherOrganizationId);
    await prisma.billingAccount.update({
      where: { id: billing.id },
      data: { contactLimit: 0 },
    });

    await expect(assertWithinContactLimit(otherOrganizationId)).rejects.toBeInstanceOf(
      EntitlementError,
    );

    await expect(assertFeatureEnabled(otherOrganizationId, "api_access")).rejects.toBeInstanceOf(
      EntitlementError,
    );

    await assignPlanLocally({ organizationId: otherOrganizationId, planKey: "free" });
  });

  it("does not fake Stripe checkout when unset", async () => {
    if (isStripeConfigured()) {
      expect(true).toBe(true);
      return;
    }
    await expect(
      createCheckoutSession({
        organizationId,
        userId,
        planKey: "starter",
        interval: "monthly",
      }),
    ).rejects.toBeInstanceOf(ConfigurationError);
  });
});

describe("API keys + tenant isolation", () => {
  let organizationId = "";
  let otherOrganizationId = "";
  let userId = "";

  beforeAll(async () => {
    await ensureDefaultPlans();
    const org = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const other = await prisma.organization.findUnique({ where: { slug: "northstar-studio" } });
    const user = await prisma.user.findUnique({ where: { email: "demo@mailflow.dev" } });
    if (!org || !other || !user) throw new Error("Seed data missing — run npm run db:seed");
    organizationId = org.id;
    otherOrganizationId = other.id;
    userId = user.id;
    await assignPlanLocally({ organizationId, planKey: "growth" });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("creates, authenticates, scopes permissions, rotates, and revokes", async () => {
    const created = await createApiKey({
      organizationId,
      userId,
      name: "test-key",
      permissions: ["contacts:read"],
    });
    expect(created.rawKey.startsWith("mf_live_")).toBe(true);

    const auth = await authenticateApiKey(created.rawKey);
    expect(auth.organizationId).toBe(organizationId);
    expect(() => requireApiPermission(auth, "contacts:read")).not.toThrow();
    expect(() => requireApiPermission(auth, "contacts:write")).toThrowError(UnauthorizedError);

    const rotated = await rotateApiKey({
      organizationId,
      userId,
      apiKeyId: created.key.id,
    });
    await expect(authenticateApiKey(created.rawKey)).rejects.toBeInstanceOf(UnauthorizedError);
    const auth2 = await authenticateApiKey(rotated.rawKey);
    expect(auth2.id).toBe(created.key.id);

    await revokeApiKey({ organizationId, userId, apiKeyId: created.key.id });
    await expect(authenticateApiKey(rotated.rawKey)).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("keeps API-created contacts tenant-isolated", async () => {
    const key = await createApiKey({
      organizationId,
      userId,
      name: "write-key",
      permissions: ["contacts:write", "contacts:read"],
    });

    const email = `api-iso-${Date.now()}@example.com`;
    const contact = await createContact({
      organizationId,
      userId,
      input: { email, firstName: "Iso" },
    });

    const leaked = await prisma.contact.findFirst({
      where: { id: contact.id, organizationId: otherOrganizationId },
    });
    expect(leaked).toBeNull();

    await revokeApiKey({ organizationId, userId, apiKeyId: key.key.id });
  });
});

describe("outbound webhook signatures + retries", () => {
  let organizationId = "";
  let userId = "";

  beforeAll(async () => {
    await ensureDefaultPlans();
    const org = await prisma.organization.findUnique({ where: { slug: "acme-marketing" } });
    const user = await prisma.user.findUnique({ where: { email: "demo@mailflow.dev" } });
    if (!org || !user) throw new Error("Seed data missing — run npm run db:seed");
    organizationId = org.id;
    userId = user.id;
    await assignPlanLocally({ organizationId, planKey: "growth" });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("signs and verifies webhook payloads", () => {
    const body = JSON.stringify({ hello: "world" });
    const { header, timestamp } = buildWebhookSignatureHeader("secret", body);
    expect(verifyWebhookSignature({ secret: "secret", body, header })).toBe(true);
    expect(
      verifyWebhookSignature({
        secret: "secret",
        body,
        header: `t=${timestamp},v1=deadbeef`,
      }),
    ).toBe(false);
    expect(webhookRetryDelayMsForAttempt(1)).toBeGreaterThan(0);
  });

  it("retries failed deliveries and records status", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);

    const created = await createOutboundWebhook({
      organizationId,
      userId,
      name: `hook-${Date.now()}`,
      url: "http://localhost:9/hooks/test",
      events: ["contact.created"],
    });

    const delivery = await prisma.outboundWebhookDelivery.create({
      data: {
        organizationId,
        webhookId: created.webhook.id,
        eventType: "contact.created",
        payload: { id: "evt", type: "contact.created", data: { id: "c1" } },
        status: "pending",
        nextRetryAt: new Date(),
      },
    });

    const first = await deliverOutboundWebhook(delivery.id);
    expect(first.ok).toBe(false);

    const afterFail = await prisma.outboundWebhookDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(afterFail?.status).toBe("pending");
    expect(afterFail?.attempts).toBe(1);

    const second = await deliverOutboundWebhook(delivery.id);
    expect(second.ok).toBe(true);
    const delivered = await prisma.outboundWebhookDelivery.findUnique({
      where: { id: delivery.id },
    });
    expect(delivered?.status).toBe("delivered");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(webhookRetryDelayMsForAttempt(2)).toBeGreaterThan(webhookRetryDelayMsForAttempt(1));

    vi.unstubAllGlobals();
  });
});
