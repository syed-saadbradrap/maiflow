-- CreateEnum
CREATE TYPE "ConsentStatus" AS ENUM ('unknown', 'opted_in', 'opted_out', 'pending');

-- CreateEnum
CREATE TYPE "ContactImportStatus" AS ENUM ('pending', 'validating', 'processing', 'completed', 'failed', 'cancelled');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ContactStatus" ADD VALUE 'complained';
ALTER TYPE "ContactStatus" ADD VALUE 'suppressed';

-- AlterTable
ALTER TABLE "contact" ADD COLUMN     "address" TEXT,
ADD COLUMN     "birthday" TIMESTAMP(3),
ADD COLUMN     "bouncedAt" TIMESTAMP(3),
ADD COLUMN     "company" TEXT,
ADD COLUMN     "complainedAt" TIMESTAMP(3),
ADD COLUMN     "consentAt" TIMESTAMP(3),
ADD COLUMN     "consentSource" TEXT,
ADD COLUMN     "consentStatus" "ConsentStatus" NOT NULL DEFAULT 'unknown',
ADD COLUMN     "lastActivityAt" TIMESTAMP(3),
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "suppressed" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "contact_note" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "authorId" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contact_note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_event" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "campaignId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_event" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "status" "ConsentStatus" NOT NULL,
    "source" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_import" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT,
    "filename" TEXT NOT NULL,
    "filePath" TEXT,
    "status" "ContactImportStatus" NOT NULL DEFAULT 'pending',
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "processedRows" INTEGER NOT NULL DEFAULT 0,
    "createdCount" INTEGER NOT NULL DEFAULT 0,
    "updatedCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "duplicateCount" INTEGER NOT NULL DEFAULT 0,
    "invalidCount" INTEGER NOT NULL DEFAULT 0,
    "mapping" JSONB,
    "options" JSONB,
    "preview" JSONB,
    "errorReport" JSONB,
    "summary" JSONB,
    "listId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "contact_import_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contact_note_organizationId_contactId_createdAt_idx" ON "contact_note"("organizationId", "contactId", "createdAt");

-- CreateIndex
CREATE INDEX "contact_event_organizationId_contactId_createdAt_idx" ON "contact_event"("organizationId", "contactId", "createdAt");

-- CreateIndex
CREATE INDEX "contact_event_organizationId_type_createdAt_idx" ON "contact_event"("organizationId", "type", "createdAt");

-- CreateIndex
CREATE INDEX "consent_event_organizationId_contactId_createdAt_idx" ON "consent_event"("organizationId", "contactId", "createdAt");

-- CreateIndex
CREATE INDEX "contact_import_organizationId_createdAt_idx" ON "contact_import"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "contact_import_organizationId_status_idx" ON "contact_import"("organizationId", "status");

-- CreateIndex
CREATE INDEX "contact_organizationId_consentStatus_idx" ON "contact"("organizationId", "consentStatus");

-- CreateIndex
CREATE INDEX "contact_organizationId_lastActivityAt_idx" ON "contact"("organizationId", "lastActivityAt");

-- CreateIndex
CREATE INDEX "contact_organizationId_suppressed_idx" ON "contact"("organizationId", "suppressed");

-- CreateIndex
CREATE INDEX "contact_organizationId_company_idx" ON "contact"("organizationId", "company");

-- CreateIndex
CREATE INDEX "contact_list_member_listId_addedAt_idx" ON "contact_list_member"("listId", "addedAt");

-- AddForeignKey
ALTER TABLE "contact_note" ADD CONSTRAINT "contact_note_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_note" ADD CONSTRAINT "contact_note_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_event" ADD CONSTRAINT "contact_event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_event" ADD CONSTRAINT "contact_event_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_event" ADD CONSTRAINT "consent_event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_event" ADD CONSTRAINT "consent_event_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_import" ADD CONSTRAINT "contact_import_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_import" ADD CONSTRAINT "contact_import_listId_fkey" FOREIGN KEY ("listId") REFERENCES "contact_list"("id") ON DELETE SET NULL ON UPDATE CASCADE;
