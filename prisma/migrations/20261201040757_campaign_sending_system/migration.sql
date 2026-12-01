-- CreateEnum
CREATE TYPE "CampaignRecipientStatus" AS ENUM ('queued', 'sending', 'sent', 'delivered', 'failed', 'bounced', 'complained', 'unsubscribed', 'skipped', 'cancelled');

-- CreateEnum
CREATE TYPE "EmailProviderType" AS ENUM ('development', 'smtp', 'ses');

-- AlterEnum
ALTER TYPE "CampaignStatus" ADD VALUE 'queued';

-- AlterTable
ALTER TABLE "campaign" ADD COLUMN     "audienceConfig" JSONB,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "confirmedAt" TIMESTAMP(3),
ADD COLUMN     "confirmedById" TEXT,
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "emailsComplained" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "emailsFailed" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "fromEmail" TEXT,
ADD COLUMN     "fromName" TEXT,
ADD COLUMN     "pausedAt" TIMESTAMP(3),
ADD COLUMN     "processedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "providerConfigId" TEXT,
ADD COLUMN     "queuedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "recipientCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "replyToEmail" TEXT,
ADD COLUMN     "sendCompletedAt" TIMESTAMP(3),
ADD COLUMN     "sendGeneration" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sendStartedAt" TIMESTAMP(3),
ADD COLUMN     "skippedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "textContent" TEXT,
ADD COLUMN     "timezone" TEXT NOT NULL DEFAULT 'UTC';

-- AlterTable
ALTER TABLE "organization_settings" ADD COLUMN     "campaignBatchSize" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "campaignRatePerSecond" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "campaignWorkerConcurrency" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "companyName" TEXT,
ADD COLUMN     "mailingAddress" TEXT;

-- CreateTable
CREATE TABLE "campaign_recipient" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "contactId" TEXT,
    "email" TEXT NOT NULL,
    "status" "CampaignRecipientStatus" NOT NULL DEFAULT 'queued',
    "skipReason" TEXT,
    "personalization" JSONB,
    "providerMessageId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sendingAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_recipient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_provider_config" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "EmailProviderType" NOT NULL,
    "name" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "config" JSONB,
    "secretsEncrypted" TEXT,
    "rateLimitPerSecond" INTEGER NOT NULL DEFAULT 10,
    "dailyLimit" INTEGER,
    "lastTestedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_provider_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_outbox" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "campaignId" TEXT,
    "recipientId" TEXT,
    "toEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "htmlContent" TEXT,
    "textContent" TEXT,
    "headers" JSONB,
    "providerType" "EmailProviderType" NOT NULL DEFAULT 'development',
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "campaign_recipient_organizationId_campaignId_status_idx" ON "campaign_recipient"("organizationId", "campaignId", "status");

-- CreateIndex
CREATE INDEX "campaign_recipient_campaignId_status_idx" ON "campaign_recipient"("campaignId", "status");

-- CreateIndex
CREATE INDEX "campaign_recipient_contactId_idx" ON "campaign_recipient"("contactId");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_recipient_campaignId_email_key" ON "campaign_recipient"("campaignId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "campaign_recipient_idempotencyKey_key" ON "campaign_recipient"("idempotencyKey");

-- CreateIndex
CREATE INDEX "email_provider_config_organizationId_type_idx" ON "email_provider_config"("organizationId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "email_provider_config_organizationId_name_key" ON "email_provider_config"("organizationId", "name");

-- CreateIndex
CREATE INDEX "email_outbox_organizationId_createdAt_idx" ON "email_outbox"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "email_outbox_campaignId_idx" ON "email_outbox"("campaignId");

-- CreateIndex
CREATE INDEX "campaign_organizationId_scheduledAt_idx" ON "campaign"("organizationId", "scheduledAt");

-- AddForeignKey
ALTER TABLE "campaign" ADD CONSTRAINT "campaign_providerConfigId_fkey" FOREIGN KEY ("providerConfigId") REFERENCES "email_provider_config"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_recipient" ADD CONSTRAINT "campaign_recipient_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campaign_recipient" ADD CONSTRAINT "campaign_recipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_provider_config" ADD CONSTRAINT "email_provider_config_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_outbox" ADD CONSTRAINT "email_outbox_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
