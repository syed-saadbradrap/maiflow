import type { BillingInterval, Prisma, SubscriptionStatus } from "@prisma/client";
import type Stripe from "stripe";
import { prisma } from "@/lib/db/prisma";
import {
  ConfigurationError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors";
import { appBaseUrl, getStripe, isStripeConfigured } from "@/lib/billing/stripe";
import { DEFAULT_PLAN_DEFINITIONS } from "@/lib/billing/plans";
import {
  applyPlanLimitsToBilling,
  ensureDefaultPlans,
  getPlanByKey,
} from "@/server/services/plans";
import { writeAuditLog } from "@/server/audit";

function periodBounds(now = new Date()) {
  const currentPeriodStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const currentPeriodEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { currentPeriodStart, currentPeriodEnd };
}

export async function ensureBillingAccount(organizationId: string) {
  await ensureDefaultPlans();
  const existing = await prisma.billingAccount.findUnique({
    where: { organizationId },
    include: { planRef: true },
  });
  if (existing) {
    if (!existing.planId) {
      const plan = await prisma.plan.findUnique({ where: { key: existing.plan } });
      if (plan) {
        return prisma.billingAccount.update({
          where: { id: existing.id },
          data: {
            planId: plan.id,
            ...applyPlanLimitsToBilling(plan),
          },
          include: { planRef: true },
        });
      }
    }
    return existing;
  }

  const free = await getPlanByKey("free");
  const { currentPeriodStart, currentPeriodEnd } = periodBounds();
  return prisma.billingAccount.create({
    data: {
      organizationId,
      planId: free.id,
      plan: free.key,
      status: "active",
      billingInterval: "monthly",
      ...applyPlanLimitsToBilling(free),
      currentPeriodStart,
      currentPeriodEnd,
      usageResetAt: currentPeriodStart,
      paymentStatus: "n/a",
    },
    include: { planRef: true },
  });
}

export async function getBillingOverview(organizationId: string) {
  const billing = await ensureBillingAccount(organizationId);
  const [invoices, plans] = await Promise.all([
    prisma.invoice.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.plan.findMany({
      where: { isActive: true, isPublic: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  return {
    billing,
    invoices,
    plans,
    stripeConfigured: isStripeConfigured(),
  };
}

async function ensureStripeCustomer(organizationId: string, email?: string | null) {
  const stripe = getStripe();
  const billing = await ensureBillingAccount(organizationId);
  if (billing.stripeCustomerId) {
    return { billing, customerId: billing.stripeCustomerId };
  }

  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org) throw new NotFoundError("Organization not found");

  const customer = await stripe.customers.create({
    email: email || billing.billingEmail || undefined,
    name: org.name,
    metadata: {
      organizationId,
      organizationSlug: org.slug,
    },
  });

  const updated = await prisma.billingAccount.update({
    where: { id: billing.id },
    data: {
      stripeCustomerId: customer.id,
      billingEmail: email || billing.billingEmail || customer.email || null,
    },
    include: { planRef: true },
  });

  return { billing: updated, customerId: customer.id };
}

function stripePriceIdForPlan(
  plan: { stripePriceIdMonthly: string | null; stripePriceIdYearly: string | null; key: string },
  interval: BillingInterval,
) {
  const priceId =
    interval === "yearly" ? plan.stripePriceIdYearly : plan.stripePriceIdMonthly;
  if (!priceId) {
    throw new ConfigurationError(
      `Stripe price ID missing for plan "${plan.key}" (${interval}). Set stripePriceIdMonthly / stripePriceIdYearly on the plan.`,
    );
  }
  return priceId;
}

export async function createCheckoutSession(params: {
  organizationId: string;
  userId: string;
  planKey: string;
  interval: BillingInterval;
  customerEmail?: string | null;
  trial?: boolean;
}) {
  if (!isStripeConfigured()) {
    throw new ConfigurationError(
      "Stripe is not configured. Checkout cannot complete without STRIPE_SECRET_KEY.",
    );
  }

  const plan = await getPlanByKey(params.planKey);
  if (plan.key === "free") {
    throw new ValidationError("Free plan does not require checkout");
  }
  if (!plan.isActive) throw new ValidationError("Plan is not available");

  const priceId = stripePriceIdForPlan(plan, params.interval);
  const { customerId } = await ensureStripeCustomer(
    params.organizationId,
    params.customerEmail,
  );
  const stripe = getStripe();
  const base = appBaseUrl();
  const definition = DEFAULT_PLAN_DEFINITIONS.find((item) => item.key === plan.key);
  const trialDays = params.trial === false ? undefined : definition?.trialDays;

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    success_url:
      process.env.STRIPE_SUCCESS_URL ||
      `${base}/settings/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:
      process.env.STRIPE_CANCEL_URL || `${base}/settings/billing?checkout=canceled`,
    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: {
      trial_period_days: trialDays,
      metadata: {
        organizationId: params.organizationId,
        planKey: plan.key,
        billingInterval: params.interval,
      },
    },
    metadata: {
      organizationId: params.organizationId,
      planKey: plan.key,
      billingInterval: params.interval,
      userId: params.userId,
    },
    allow_promotion_codes: true,
  });

  if (!session.url) {
    throw new ConfigurationError("Stripe checkout session did not return a URL");
  }

  await writeAuditLog({
    action: "billing.checkout_started",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "billing",
    resourceId: session.id,
    metadata: { planKey: plan.key, interval: params.interval },
  });

  return { url: session.url, sessionId: session.id };
}

export async function createCustomerPortalSession(params: {
  organizationId: string;
  userId: string;
}) {
  if (!isStripeConfigured()) {
    throw new ConfigurationError(
      "Stripe is not configured. Customer portal requires STRIPE_SECRET_KEY.",
    );
  }

  const { customerId } = await ensureStripeCustomer(params.organizationId);
  const stripe = getStripe();
  const base = appBaseUrl();
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${base}/settings/billing`,
  });

  await writeAuditLog({
    action: "billing.portal_opened",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "billing",
    resourceId: customerId,
  });

  return { url: session.url };
}

export async function startTrial(params: {
  organizationId: string;
  userId: string;
  planKey: string;
  days?: number;
}) {
  const plan = await getPlanByKey(params.planKey);
  if (plan.key === "free") throw new ValidationError("Free plan has no trial");
  const definition = DEFAULT_PLAN_DEFINITIONS.find((item) => item.key === plan.key);
  const days = params.days ?? definition?.trialDays ?? 14;
  const trialEndsAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  const billing = await prisma.billingAccount.update({
    where: { organizationId: params.organizationId },
    data: {
      planId: plan.id,
      plan: plan.key,
      status: "trialing",
      trialEndsAt,
      paymentStatus: "trialing",
      ...applyPlanLimitsToBilling(plan),
    },
    include: { planRef: true },
  });

  await writeAuditLog({
    action: "billing.trial_started",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "billing",
    resourceId: billing.id,
    metadata: { planKey: plan.key, days },
  });

  return billing;
}

export async function assignPlanLocally(params: {
  organizationId: string;
  planKey: string;
  interval?: BillingInterval;
  status?: SubscriptionStatus;
}) {
  const plan = await getPlanByKey(params.planKey);
  return prisma.billingAccount.update({
    where: { organizationId: params.organizationId },
    data: {
      planId: plan.id,
      plan: plan.key,
      billingInterval: params.interval ?? "monthly",
      status: params.status ?? (plan.key === "free" ? "active" : "active"),
      ...applyPlanLimitsToBilling(plan),
      cancelAtPeriodEnd: false,
      canceledAt: null,
      lastPaymentError: null,
      paymentStatus: plan.key === "free" ? "n/a" : "active",
    },
    include: { planRef: true },
  });
}

export async function cancelSubscription(params: {
  organizationId: string;
  userId: string;
  immediately?: boolean;
}) {
  const billing = await ensureBillingAccount(params.organizationId);

  if (billing.stripeSubscriptionId && isStripeConfigured()) {
    const stripe = getStripe();
    if (params.immediately) {
      await stripe.subscriptions.cancel(billing.stripeSubscriptionId);
    } else {
      await stripe.subscriptions.update(billing.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
    }
  }

  const updated = await prisma.billingAccount.update({
    where: { id: billing.id },
    data: params.immediately
      ? {
          status: "canceled",
          canceledAt: new Date(),
          cancelAtPeriodEnd: false,
          paymentStatus: "canceled",
        }
      : {
          cancelAtPeriodEnd: true,
        },
    include: { planRef: true },
  });

  await writeAuditLog({
    action: params.immediately ? "billing.canceled" : "billing.cancel_scheduled",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "billing",
    resourceId: updated.id,
  });

  return updated;
}

export async function renewSubscription(params: {
  organizationId: string;
  userId: string;
}) {
  const billing = await ensureBillingAccount(params.organizationId);

  if (billing.stripeSubscriptionId && isStripeConfigured()) {
    const stripe = getStripe();
    await stripe.subscriptions.update(billing.stripeSubscriptionId, {
      cancel_at_period_end: false,
    });
  }

  const updated = await prisma.billingAccount.update({
    where: { id: billing.id },
    data: {
      cancelAtPeriodEnd: false,
      canceledAt: null,
      status: billing.status === "canceled" ? "active" : billing.status,
      paymentStatus: billing.paymentStatus === "canceled" ? "active" : billing.paymentStatus,
    },
    include: { planRef: true },
  });

  await writeAuditLog({
    action: "billing.renewed",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "billing",
    resourceId: updated.id,
  });

  return updated;
}

export async function changePlan(params: {
  organizationId: string;
  userId: string;
  planKey: string;
  interval: BillingInterval;
}) {
  const plan = await getPlanByKey(params.planKey);
  const billing = await ensureBillingAccount(params.organizationId);

  if (plan.key === "free") {
    if (billing.stripeSubscriptionId && isStripeConfigured()) {
      const stripe = getStripe();
      await stripe.subscriptions.cancel(billing.stripeSubscriptionId);
    }
    const updated = await assignPlanLocally({
      organizationId: params.organizationId,
      planKey: "free",
      interval: params.interval,
      status: "active",
    });
    await prisma.billingAccount.update({
      where: { id: updated.id },
      data: {
        stripeSubscriptionId: null,
        stripePriceId: null,
      },
    });
    await writeAuditLog({
      action: "billing.downgraded",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "billing",
      resourceId: updated.id,
      metadata: { planKey: "free" },
    });
    return { mode: "local" as const, billing: updated };
  }

  if (!isStripeConfigured()) {
    throw new ConfigurationError(
      "Stripe is not configured. Paid plan changes require a real Stripe checkout or subscription update.",
    );
  }

  if (!billing.stripeSubscriptionId) {
    const checkout = await createCheckoutSession({
      organizationId: params.organizationId,
      userId: params.userId,
      planKey: plan.key,
      interval: params.interval,
    });
    return { mode: "checkout" as const, ...checkout };
  }

  const stripe = getStripe();
  const priceId = stripePriceIdForPlan(plan, params.interval);
  const subscription = await stripe.subscriptions.retrieve(billing.stripeSubscriptionId);
  const itemId = subscription.items.data[0]?.id;
  if (!itemId) {
    throw new ValidationError("Stripe subscription has no items to update");
  }

  const updatedSubscription = await stripe.subscriptions.update(billing.stripeSubscriptionId, {
    items: [{ id: itemId, price: priceId }],
    proration_behavior: "create_prorations",
    metadata: {
      organizationId: params.organizationId,
      planKey: plan.key,
      billingInterval: params.interval,
    },
    cancel_at_period_end: false,
  });

  const synced = await syncSubscriptionFromStripe(updatedSubscription);
  await writeAuditLog({
    action: "billing.plan_changed",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "billing",
    resourceId: synced.id,
    metadata: { planKey: plan.key, interval: params.interval },
  });

  return { mode: "updated" as const, billing: synced };
}

function mapStripeSubscriptionStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
      return "past_due";
    case "canceled":
      return "canceled";
    case "incomplete":
    case "incomplete_expired":
      return "incomplete";
    case "unpaid":
      return "unpaid";
    case "paused":
      return "paused";
    default:
      return "active";
  }
}

export async function syncSubscriptionFromStripe(subscription: Stripe.Subscription) {
  const organizationId =
    subscription.metadata.organizationId ||
    (await prisma.billingAccount.findFirst({
      where: { stripeSubscriptionId: subscription.id },
      select: { organizationId: true },
    }))?.organizationId;

  if (!organizationId) {
    throw new NotFoundError("No organization mapped to Stripe subscription");
  }

  const price = subscription.items.data[0]?.price;
  const priceId = typeof price === "string" ? price : price?.id;
  const interval =
    (subscription.metadata.billingInterval as BillingInterval | undefined) ||
    (typeof price !== "string" && price?.recurring?.interval === "year"
      ? "yearly"
      : "monthly");

  let planKey: string | undefined = subscription.metadata.planKey || undefined;
  if (!planKey && priceId) {
    const matched = await prisma.plan.findFirst({
      where: {
        OR: [{ stripePriceIdMonthly: priceId }, { stripePriceIdYearly: priceId }],
      },
    });
    planKey = matched?.key;
  }
  const resolvedPlanKey = planKey ?? "starter";

  const plan = await getPlanByKey(resolvedPlanKey);
  const status = mapStripeSubscriptionStatus(subscription.status);
  const item = subscription.items.data[0] as
    | (Stripe.SubscriptionItem & {
        current_period_start?: number;
        current_period_end?: number;
      })
    | undefined;
  const periodStartSec =
    item?.current_period_start ??
    (subscription as Stripe.Subscription & { current_period_start?: number }).current_period_start;
  const periodEndSec =
    item?.current_period_end ??
    (subscription as Stripe.Subscription & { current_period_end?: number }).current_period_end;

  return prisma.billingAccount.update({
    where: { organizationId },
    data: {
      planId: plan.id,
      plan: plan.key,
      billingInterval: interval,
      status,
      stripeSubscriptionId: subscription.id,
      stripePriceId: priceId ?? null,
      stripeCustomerId:
        typeof subscription.customer === "string"
          ? subscription.customer
          : subscription.customer.id,
      trialEndsAt: subscription.trial_end
        ? new Date(subscription.trial_end * 1000)
        : null,
      currentPeriodStart: periodStartSec ? new Date(periodStartSec * 1000) : null,
      currentPeriodEnd: periodEndSec ? new Date(periodEndSec * 1000) : null,
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      canceledAt: subscription.canceled_at
        ? new Date(subscription.canceled_at * 1000)
        : null,
      paymentStatus: subscription.status,
      lastPaymentError: null,
      ...applyPlanLimitsToBilling(plan),
    },
    include: { planRef: true },
  });
}

export async function upsertInvoiceFromStripe(invoice: Stripe.Invoice) {
  const customerId =
    typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
  if (!customerId) return null;

  const billing = await prisma.billingAccount.findUnique({
    where: { stripeCustomerId: customerId },
  });
  if (!billing) return null;

  const data: Prisma.InvoiceUncheckedCreateInput = {
    organizationId: billing.organizationId,
    stripeInvoiceId: invoice.id,
    number: invoice.number,
    amountCents: invoice.amount_paid || invoice.amount_due || 0,
    currency: invoice.currency,
    status: invoice.status || "open",
    hostedInvoiceUrl: invoice.hosted_invoice_url,
    pdfUrl: invoice.invoice_pdf,
    periodStart: invoice.period_start ? new Date(invoice.period_start * 1000) : null,
    periodEnd: invoice.period_end ? new Date(invoice.period_end * 1000) : null,
    paidAt: invoice.status_transitions?.paid_at
      ? new Date(invoice.status_transitions.paid_at * 1000)
      : null,
  };

  return prisma.invoice.upsert({
    where: { stripeInvoiceId: invoice.id },
    create: data,
    update: {
      number: data.number,
      amountCents: data.amountCents,
      currency: data.currency,
      status: data.status,
      hostedInvoiceUrl: data.hostedInvoiceUrl,
      pdfUrl: data.pdfUrl,
      periodStart: data.periodStart,
      periodEnd: data.periodEnd,
      paidAt: data.paidAt,
    },
  });
}

export async function handleStripeWebhookEvent(event: Stripe.Event) {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode === "subscription" && session.subscription) {
        const stripe = getStripe();
        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription.id;
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        if (session.metadata?.organizationId) {
          subscription.metadata = {
            ...subscription.metadata,
            ...session.metadata,
          };
        }
        await syncSubscriptionFromStripe(subscription);
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      await syncSubscriptionFromStripe(event.data.object as Stripe.Subscription);
      break;
    }
    case "invoice.paid":
    case "invoice.payment_succeeded":
    case "invoice.finalized":
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      await upsertInvoiceFromStripe(invoice);
      const customerId =
        typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
      if (customerId) {
        const failed = event.type === "invoice.payment_failed";
        await prisma.billingAccount.updateMany({
          where: { stripeCustomerId: customerId },
          data: failed
            ? {
                status: "past_due",
                paymentStatus: "failed",
                lastPaymentError:
                  invoice.last_finalization_error?.message ||
                  "Invoice payment failed",
              }
            : {
                paymentStatus: invoice.status || "paid",
                lastPaymentError: null,
                status: "active",
              },
        });
      }
      break;
    }
    default:
      break;
  }
}
