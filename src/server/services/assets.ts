import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { detectImageMimeFromMagic } from "@/lib/security/image-magic";
import { writeAuditLog } from "@/server/audit";
import { deleteStoredObject, storeUpload } from "@/lib/storage";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/validations/email-designer";

export async function listAssets(organizationId: string) {
  return prisma.mediaAsset.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
  });
}

export async function getAsset(organizationId: string, assetId: string) {
  const asset = await prisma.mediaAsset.findFirst({
    where: { id: assetId, organizationId },
  });
  if (!asset) throw new NotFoundError("Asset not found");
  return asset;
}

export async function uploadAsset(params: {
  organizationId: string;
  userId: string;
  fileName: string;
  mimeType: string;
  body: Buffer;
  altText?: string;
}) {
  if (params.body.byteLength > MAX_IMAGE_BYTES) {
    throw new ValidationError("Image must be 5MB or smaller");
  }

  // Trust magic bytes over client Content-Type (prevents spoofed uploads).
  const detected = detectImageMimeFromMagic(params.body);
  if (!ALLOWED_IMAGE_TYPES.includes(detected.mimeType)) {
    throw new ValidationError("Only JPEG, PNG, GIF, and WebP images are allowed");
  }
  if (
    params.mimeType &&
    params.mimeType !== "application/octet-stream" &&
    params.mimeType !== detected.mimeType
  ) {
    throw new ValidationError("Declared file type does not match file contents");
  }

  const mimeType = detected.mimeType;

  const stored = await storeUpload({
    organizationId: params.organizationId,
    fileName: params.fileName,
    mimeType,
    body: params.body,
  });

  const asset = await prisma.mediaAsset.create({
    data: {
      organizationId: params.organizationId,
      createdById: params.userId,
      fileName: params.fileName,
      mimeType,
      sizeBytes: params.body.byteLength,
      url: stored.url,
      storageKey: stored.storageKey,
      storageProvider: stored.storageProvider,
      altText: params.altText || null,
    },
  });

  await writeAuditLog({
    action: "media_asset.uploaded",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "media_asset",
    resourceId: asset.id,
  });

  return asset;
}

export async function deleteAsset(params: {
  organizationId: string;
  userId: string;
  assetId: string;
}) {
  const asset = await getAsset(params.organizationId, params.assetId);
  await deleteStoredObject({
    storageKey: asset.storageKey,
    storageProvider: asset.storageProvider,
    url: asset.url,
  });
  await prisma.mediaAsset.delete({ where: { id: asset.id } });
  await writeAuditLog({
    action: "media_asset.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "media_asset",
    resourceId: asset.id,
  });
}
