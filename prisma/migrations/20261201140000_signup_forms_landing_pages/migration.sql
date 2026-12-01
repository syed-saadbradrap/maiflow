-- CreateEnum
CREATE TYPE "SignupFormStatus" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "SignupFormType" AS ENUM ('embedded', 'popup', 'inline', 'floating', 'landing_page');

-- CreateEnum
CREATE TYPE "SignupFormSubmissionStatus" AS ENUM ('pending_confirmation', 'completed', 'rejected', 'duplicate');

-- CreateEnum
CREATE TYPE "LandingPageStatus" AS ENUM ('draft', 'published', 'archived');

-- AlterTable signup_form
ALTER TABLE "signup_form" ADD COLUMN "formType" "SignupFormType" NOT NULL DEFAULT 'embedded';
ALTER TABLE "signup_form" ADD COLUMN "formJson" JSONB;
ALTER TABLE "signup_form" ADD COLUMN "settings" JSONB;
ALTER TABLE "signup_form" ADD COLUMN "publishedAt" TIMESTAMP(3);
ALTER TABLE "signup_form" ADD COLUMN "submissionCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "signup_form" ADD COLUMN "createdById" TEXT;

-- Convert status string to enum
ALTER TABLE "signup_form" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "signup_form" ALTER COLUMN "status" TYPE "SignupFormStatus" USING (
  CASE
    WHEN "status" = 'published' THEN 'published'::"SignupFormStatus"
    WHEN "status" = 'archived' THEN 'archived'::"SignupFormStatus"
    ELSE 'draft'::"SignupFormStatus"
  END
);
ALTER TABLE "signup_form" ALTER COLUMN "status" SET DEFAULT 'draft';

CREATE INDEX "signup_form_organizationId_status_idx" ON "signup_form"("organizationId", "status");
CREATE INDEX "signup_form_organizationId_formType_idx" ON "signup_form"("organizationId", "formType");

-- CreateTable signup_form_submission
CREATE TABLE "signup_form_submission" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "contactId" TEXT,
    "email" TEXT NOT NULL,
    "payload" JSONB,
    "status" "SignupFormSubmissionStatus" NOT NULL DEFAULT 'completed',
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "honeypotTriggered" BOOLEAN NOT NULL DEFAULT false,
    "confirmationToken" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "signup_form_submission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "signup_form_submission_confirmationToken_key" ON "signup_form_submission"("confirmationToken");
CREATE INDEX "signup_form_submission_organizationId_formId_createdAt_idx" ON "signup_form_submission"("organizationId", "formId", "createdAt");
CREATE INDEX "signup_form_submission_formId_email_idx" ON "signup_form_submission"("formId", "email");
CREATE INDEX "signup_form_submission_organizationId_email_idx" ON "signup_form_submission"("organizationId", "email");

ALTER TABLE "signup_form_submission" ADD CONSTRAINT "signup_form_submission_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "signup_form_submission" ADD CONSTRAINT "signup_form_submission_formId_fkey" FOREIGN KEY ("formId") REFERENCES "signup_form"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable landing_page
ALTER TABLE "landing_page" ADD COLUMN "pageJson" JSONB;
ALTER TABLE "landing_page" ADD COLUMN "seoTitle" TEXT;
ALTER TABLE "landing_page" ADD COLUMN "metaDescription" TEXT;
ALTER TABLE "landing_page" ADD COLUMN "ogImage" TEXT;
ALTER TABLE "landing_page" ADD COLUMN "signupFormId" TEXT;
ALTER TABLE "landing_page" ADD COLUMN "publishedAt" TIMESTAMP(3);
ALTER TABLE "landing_page" ADD COLUMN "createdById" TEXT;

ALTER TABLE "landing_page" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "landing_page" ALTER COLUMN "status" TYPE "LandingPageStatus" USING (
  CASE
    WHEN "status" = 'published' THEN 'published'::"LandingPageStatus"
    WHEN "status" = 'archived' THEN 'archived'::"LandingPageStatus"
    ELSE 'draft'::"LandingPageStatus"
  END
);
ALTER TABLE "landing_page" ALTER COLUMN "status" SET DEFAULT 'draft';

CREATE INDEX "landing_page_organizationId_status_idx" ON "landing_page"("organizationId", "status");
CREATE INDEX "landing_page_signupFormId_idx" ON "landing_page"("signupFormId");

ALTER TABLE "landing_page" ADD CONSTRAINT "landing_page_signupFormId_fkey" FOREIGN KEY ("signupFormId") REFERENCES "signup_form"("id") ON DELETE SET NULL ON UPDATE CASCADE;
