-- AlterEnum
ALTER TYPE "AutomationStatus" ADD VALUE 'stopped';

-- CreateEnum
CREATE TYPE "AutomationEnrollmentStatus" AS ENUM ('active', 'waiting', 'completed', 'exited', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "AutomationStepRunStatus" AS ENUM ('pending', 'running', 'waiting', 'completed', 'skipped', 'failed');

-- AlterTable
ALTER TABLE "automation" DROP COLUMN "steps",
ADD COLUMN "workflowJson" JSONB,
ADD COLUMN "publishedJson" JSONB,
ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'UTC',
ADD COLUMN "allowReentry" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "exitOnUnsubscribe" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "maxStepsPerRun" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN "enrolledCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "activeCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "completedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "exitedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "failedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "emailsSent" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "emailsOpened" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "emailsClicked" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "activatedAt" TIMESTAMP(3),
ADD COLUMN "pausedAt" TIMESTAMP(3),
ADD COLUMN "stoppedAt" TIMESTAMP(3),
ADD COLUMN "createdById" TEXT;

ALTER TABLE "automation" ALTER COLUMN "triggerType" SET DEFAULT 'manual';

-- CreateIndex
CREATE INDEX "automation_organizationId_triggerType_status_idx" ON "automation"("organizationId", "triggerType", "status");

-- CreateTable
CREATE TABLE "automation_version" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "automationId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "workflowJson" JSONB NOT NULL,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_enrollment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "automationId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "status" "AutomationEnrollmentStatus" NOT NULL DEFAULT 'active',
    "workflowVersion" INTEGER NOT NULL DEFAULT 1,
    "currentNodeId" TEXT,
    "triggerType" TEXT NOT NULL,
    "triggerKey" TEXT NOT NULL,
    "context" JSONB,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "waitingUntil" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "exitedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "exitReason" TEXT,
    "lastError" TEXT,
    "stepsExecuted" INTEGER NOT NULL DEFAULT 0,
    "emailsSent" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_enrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_step_run" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "automationId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "nodeType" TEXT NOT NULL,
    "nodeKind" TEXT NOT NULL,
    "status" "AutomationStepRunStatus" NOT NULL DEFAULT 'pending',
    "idempotencyKey" TEXT NOT NULL,
    "input" JSONB,
    "output" JSONB,
    "errorMessage" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automation_step_run_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "automation_version_automationId_version_key" ON "automation_version"("automationId", "version");
CREATE INDEX "automation_version_organizationId_automationId_idx" ON "automation_version"("organizationId", "automationId");

CREATE UNIQUE INDEX "automation_enrollment_automationId_contactId_triggerKey_key" ON "automation_enrollment"("automationId", "contactId", "triggerKey");
CREATE INDEX "automation_enrollment_organizationId_automationId_status_idx" ON "automation_enrollment"("organizationId", "automationId", "status");
CREATE INDEX "automation_enrollment_contactId_status_idx" ON "automation_enrollment"("contactId", "status");
CREATE INDEX "automation_enrollment_status_waitingUntil_idx" ON "automation_enrollment"("status", "waitingUntil");

CREATE UNIQUE INDEX "automation_step_run_idempotencyKey_key" ON "automation_step_run"("idempotencyKey");
CREATE INDEX "automation_step_run_enrollmentId_createdAt_idx" ON "automation_step_run"("enrollmentId", "createdAt");
CREATE INDEX "automation_step_run_automationId_status_idx" ON "automation_step_run"("automationId", "status");
CREATE INDEX "automation_step_run_organizationId_createdAt_idx" ON "automation_step_run"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "automation_version" ADD CONSTRAINT "automation_version_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "automation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "automation_enrollment" ADD CONSTRAINT "automation_enrollment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "automation_enrollment" ADD CONSTRAINT "automation_enrollment_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "automation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "automation_enrollment" ADD CONSTRAINT "automation_enrollment_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "automation_step_run" ADD CONSTRAINT "automation_step_run_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "automation_step_run" ADD CONSTRAINT "automation_step_run_automationId_fkey" FOREIGN KEY ("automationId") REFERENCES "automation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "automation_step_run" ADD CONSTRAINT "automation_step_run_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "automation_enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "automation_step_run" ADD CONSTRAINT "automation_step_run_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
