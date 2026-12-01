-- CreateEnum
CREATE TYPE "EmailTemplateCategory" AS ENUM ('newsletter', 'promotional', 'welcome', 'announcement', 'transactional', 'simple', 'custom');

-- DropIndex
DROP INDEX "email_template_organizationId_idx";

-- AlterTable
ALTER TABLE "campaign" ADD COLUMN     "editorJson" JSONB;

-- AlterTable
ALTER TABLE "email_template" DROP COLUMN "jsonContent",
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "editorJson" JSONB,
ADD COLUMN     "isSystem" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "previewText" TEXT,
ADD COLUMN     "thumbnailUrl" TEXT,
ALTER COLUMN "htmlContent" SET DEFAULT '',
DROP COLUMN "category",
ADD COLUMN     "category" "EmailTemplateCategory" NOT NULL DEFAULT 'custom';

-- CreateTable
CREATE TABLE "media_asset" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "url" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "storageProvider" TEXT NOT NULL DEFAULT 'local',
    "altText" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_asset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "media_asset_organizationId_createdAt_idx" ON "media_asset"("organizationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "media_asset_organizationId_storageKey_key" ON "media_asset"("organizationId", "storageKey");

-- CreateIndex
CREATE INDEX "email_template_organizationId_category_idx" ON "email_template"("organizationId", "category");

-- CreateIndex
CREATE INDEX "email_template_organizationId_updatedAt_idx" ON "email_template"("organizationId", "updatedAt");

-- AddForeignKey
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
