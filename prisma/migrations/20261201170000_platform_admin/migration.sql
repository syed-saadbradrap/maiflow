-- CreateEnum
CREATE TYPE "PlatformRole" AS ENUM ('none', 'support', 'admin', 'super_admin');

-- AlterTable user
ALTER TABLE "user" ADD COLUMN "platformRole" "PlatformRole" NOT NULL DEFAULT 'none';
ALTER TABLE "user" ADD COLUMN "suspendedAt" TIMESTAMP(3);
ALTER TABLE "user" ADD COLUMN "suspendedReason" TEXT;
CREATE INDEX "user_platformRole_idx" ON "user"("platformRole");
CREATE INDEX "user_suspendedAt_idx" ON "user"("suspendedAt");

-- AlterTable organization
ALTER TABLE "organization" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'active';
ALTER TABLE "organization" ADD COLUMN "suspendedAt" TIMESTAMP(3);
ALTER TABLE "organization" ADD COLUMN "suspendedReason" TEXT;
CREATE INDEX "organization_status_idx" ON "organization"("status");

-- CreateTable abuse_report
CREATE TABLE "abuse_report" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "contactId" TEXT,
    "reporterEmail" TEXT,
    "subject" TEXT NOT NULL,
    "details" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "resolution" TEXT,
    "createdById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "abuse_report_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "abuse_report_status_createdAt_idx" ON "abuse_report"("status", "createdAt");
CREATE INDEX "abuse_report_organizationId_createdAt_idx" ON "abuse_report"("organizationId", "createdAt");
ALTER TABLE "abuse_report" ADD CONSTRAINT "abuse_report_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;
