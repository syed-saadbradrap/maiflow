-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('trialing', 'active', 'past_due', 'canceled', 'incomplete', 'unpaid', 'paused');

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('monthly', 'yearly');

-- CreateTable plan
CREATE TABLE "plan" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "monthlyPriceCents" INTEGER NOT NULL DEFAULT 0,
    "yearlyPriceCents" INTEGER NOT NULL DEFAULT 0,
    "contactLimit" INTEGER NOT NULL DEFAULT 500,
    "emailLimit" INTEGER NOT NULL DEFAULT 2000,
    "teamMemberLimit" INTEGER NOT NULL DEFAULT 1,
    "automationLimit" INTEGER NOT NULL DEFAULT 1,
    "campaignLimit" INTEGER NOT NULL DEFAULT 5,
    "features" JSONB,
    "stripePriceIdMonthly" TEXT,
    "stripePriceIdYearly" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "plan_key_key" ON "plan"("key");
CREATE INDEX "plan_isActive_sortOrder_idx" ON "plan"("isActive", "sortOrder");

-- AlterTable billing_account
ALTER TABLE "billing_account" ADD COLUMN "planId" TEXT;
ALTER TABLE "billing_account" ADD COLUMN "billingInterval" "BillingInterval" NOT NULL DEFAULT 'monthly';
ALTER TABLE "billing_account" ADD COLUMN "teamMemberLimit" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "billing_account" ADD COLUMN "automationLimit" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "billing_account" ADD COLUMN "campaignLimit" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "billing_account" ADD COLUMN "campaignsCreatedMonth" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "billing_account" ADD COLUMN "usageResetAt" TIMESTAMP(3);
ALTER TABLE "billing_account" ADD COLUMN "trialEndsAt" TIMESTAMP(3);
ALTER TABLE "billing_account" ADD COLUMN "currentPeriodStart" TIMESTAMP(3);
ALTER TABLE "billing_account" ADD COLUMN "currentPeriodEnd" TIMESTAMP(3);
ALTER TABLE "billing_account" ADD COLUMN "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "billing_account" ADD COLUMN "canceledAt" TIMESTAMP(3);
ALTER TABLE "billing_account" ADD COLUMN "stripeCustomerId" TEXT;
ALTER TABLE "billing_account" ADD COLUMN "stripeSubscriptionId" TEXT;
ALTER TABLE "billing_account" ADD COLUMN "stripePriceId" TEXT;
ALTER TABLE "billing_account" ADD COLUMN "paymentStatus" TEXT NOT NULL DEFAULT 'n/a';
ALTER TABLE "billing_account" ADD COLUMN "lastPaymentError" TEXT;

ALTER TABLE "billing_account" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "billing_account" ALTER COLUMN "status" TYPE "SubscriptionStatus" USING (
  CASE
    WHEN "status" IN ('trialing','active','past_due','canceled','incomplete','unpaid','paused') THEN "status"::"SubscriptionStatus"
    ELSE 'active'::"SubscriptionStatus"
  END
);
ALTER TABLE "billing_account" ALTER COLUMN "status" SET DEFAULT 'active';

CREATE UNIQUE INDEX "billing_account_stripeCustomerId_key" ON "billing_account"("stripeCustomerId");
CREATE UNIQUE INDEX "billing_account_stripeSubscriptionId_key" ON "billing_account"("stripeSubscriptionId");
CREATE INDEX "billing_account_status_idx" ON "billing_account"("status");
CREATE INDEX "billing_account_plan_idx" ON "billing_account"("plan");

ALTER TABLE "billing_account" ADD CONSTRAINT "billing_account_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable invoice
CREATE TABLE "invoice" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "stripeInvoiceId" TEXT,
    "number" TEXT,
    "amountCents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'usd',
    "status" TEXT NOT NULL,
    "hostedInvoiceUrl" TEXT,
    "pdfUrl" TEXT,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "invoice_stripeInvoiceId_key" ON "invoice"("stripeInvoiceId");
CREATE INDEX "invoice_organizationId_createdAt_idx" ON "invoice"("organizationId", "createdAt");
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable usage_meter
CREATE TABLE "usage_meter" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "contacts" INTEGER NOT NULL DEFAULT 0,
    "emailsSent" INTEGER NOT NULL DEFAULT 0,
    "campaignsCreated" INTEGER NOT NULL DEFAULT 0,
    "automationsActive" INTEGER NOT NULL DEFAULT 0,
    "teamMembers" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usage_meter_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "usage_meter_organizationId_periodStart_key" ON "usage_meter"("organizationId", "periodStart");
CREATE INDEX "usage_meter_organizationId_periodEnd_idx" ON "usage_meter"("organizationId", "periodEnd");
ALTER TABLE "usage_meter" ADD CONSTRAINT "usage_meter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable api_key
CREATE TABLE "api_key" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "permissions" JSONB NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "api_key_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "api_key_keyHash_key" ON "api_key"("keyHash");
CREATE INDEX "api_key_organizationId_revokedAt_idx" ON "api_key"("organizationId", "revokedAt");
CREATE INDEX "api_key_keyPrefix_idx" ON "api_key"("keyPrefix");
ALTER TABLE "api_key" ADD CONSTRAINT "api_key_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable outbound_webhook
CREATE TABLE "outbound_webhook" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "secretEncrypted" TEXT NOT NULL,
    "events" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "lastDeliveredAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outbound_webhook_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "outbound_webhook_organizationId_status_idx" ON "outbound_webhook"("organizationId", "status");
ALTER TABLE "outbound_webhook" ADD CONSTRAINT "outbound_webhook_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable outbound_webhook_delivery
CREATE TABLE "outbound_webhook_delivery" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "webhookId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "responseCode" INTEGER,
    "lastError" TEXT,
    "nextRetryAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outbound_webhook_delivery_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "outbound_webhook_delivery_webhookId_createdAt_idx" ON "outbound_webhook_delivery"("webhookId", "createdAt");
CREATE INDEX "outbound_webhook_delivery_organizationId_status_nextRetryAt_idx" ON "outbound_webhook_delivery"("organizationId", "status", "nextRetryAt");
ALTER TABLE "outbound_webhook_delivery" ADD CONSTRAINT "outbound_webhook_delivery_webhookId_fkey" FOREIGN KEY ("webhookId") REFERENCES "outbound_webhook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable integration
ALTER TABLE "integration" ADD COLUMN "authType" TEXT NOT NULL DEFAULT 'oauth';
ALTER TABLE "integration" ADD COLUMN "credentialsEncrypted" TEXT;
ALTER TABLE "integration" ADD COLUMN "scopes" JSONB;
ALTER TABLE "integration" ADD COLUMN "externalAccountId" TEXT;
ALTER TABLE "integration" ADD COLUMN "externalAccountLabel" TEXT;
ALTER TABLE "integration" ADD COLUMN "lastSyncAt" TIMESTAMP(3);
ALTER TABLE "integration" ADD COLUMN "lastError" TEXT;
ALTER TABLE "integration" ADD COLUMN "connectedAt" TIMESTAMP(3);

CREATE INDEX "integration_organizationId_provider_idx" ON "integration"("organizationId", "provider");
CREATE INDEX "integration_organizationId_status_idx" ON "integration"("organizationId", "status");
