-- AlterTable campaign
ALTER TABLE "campaign" ADD COLUMN "uniqueOpens" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "campaign" ADD COLUMN "uniqueClicks" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "campaign" ADD COLUMN "emailsSoftBounced" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "campaign" ADD COLUMN "emailsHardBounced" INTEGER NOT NULL DEFAULT 0;

-- AlterTable campaign_recipient
ALTER TABLE "campaign_recipient" ADD COLUMN "openedAt" TIMESTAMP(3);
ALTER TABLE "campaign_recipient" ADD COLUMN "clickedAt" TIMESTAMP(3);
ALTER TABLE "campaign_recipient" ADD COLUMN "openCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "campaign_recipient" ADD COLUMN "clickCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "campaign_recipient" ADD COLUMN "bounceType" TEXT;

-- CreateEnum
CREATE TYPE "EmailTrackingEventType" AS ENUM ('queued', 'sent', 'delivered', 'hard_bounce', 'soft_bounce', 'open', 'click', 'unsubscribe', 'complaint');

-- CreateTable
CREATE TABLE "email_tracking_event" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "campaignId" TEXT,
    "recipientId" TEXT,
    "contactId" TEXT,
    "type" "EmailTrackingEventType" NOT NULL,
    "url" TEXT,
    "linkId" TEXT,
    "userAgent" TEXT,
    "ipHash" TEXT,
    "isUnique" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_tracking_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "email_tracking_event_organizationId_createdAt_idx" ON "email_tracking_event"("organizationId", "createdAt");
CREATE INDEX "email_tracking_event_organizationId_type_createdAt_idx" ON "email_tracking_event"("organizationId", "type", "createdAt");
CREATE INDEX "email_tracking_event_campaignId_type_createdAt_idx" ON "email_tracking_event"("campaignId", "type", "createdAt");
CREATE INDEX "email_tracking_event_contactId_createdAt_idx" ON "email_tracking_event"("contactId", "createdAt");
CREATE INDEX "email_tracking_event_recipientId_type_idx" ON "email_tracking_event"("recipientId", "type");

ALTER TABLE "email_tracking_event" ADD CONSTRAINT "email_tracking_event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "email_tracking_event" ADD CONSTRAINT "email_tracking_event_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "campaign_link" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "totalClicks" INTEGER NOT NULL DEFAULT 0,
    "uniqueClicks" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_link_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "campaign_link_campaignId_url_key" ON "campaign_link"("campaignId", "url");
CREATE INDEX "campaign_link_organizationId_campaignId_idx" ON "campaign_link"("organizationId", "campaignId");

ALTER TABLE "campaign_link" ADD CONSTRAINT "campaign_link_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "campaign_link" ADD CONSTRAINT "campaign_link_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
