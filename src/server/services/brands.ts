import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";
import type { BrandInput, BrandUpdate } from "@/lib/validations/brands";

function resolveReplyTo(fromEmail: string, replyToEmail?: string | null) {
  const trimmed = replyToEmail?.trim();
  return trimmed ? trimmed : fromEmail;
}

async function unsetDefaultBrands(organizationId: string, exceptId?: string) {
  await prisma.brand.updateMany({
    where: {
      organizationId,
      isDefault: true,
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    data: { isDefault: false },
  });
}

export async function listBrands(organizationId: string) {
  return prisma.brand.findMany({
    where: { organizationId },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
}

export async function getBrand(organizationId: string, brandId: string) {
  const brand = await prisma.brand.findFirst({
    where: { id: brandId, organizationId },
  });
  if (!brand) throw new NotFoundError("Brand not found");
  return brand;
}

export async function createBrand(params: {
  organizationId: string;
  userId: string;
  input: BrandInput;
}) {
  const existing = await prisma.brand.findUnique({
    where: {
      organizationId_name: {
        organizationId: params.organizationId,
        name: params.input.name,
      },
    },
  });
  if (existing) throw new ValidationError("A brand with this name already exists");

  const brandCount = await prisma.brand.count({
    where: { organizationId: params.organizationId },
  });
  const makeDefault = params.input.isDefault || brandCount === 0;

  if (makeDefault) {
    await unsetDefaultBrands(params.organizationId);
  }

  const fromEmail = params.input.fromEmail.trim();
  const brand = await prisma.brand.create({
    data: {
      organizationId: params.organizationId,
      name: params.input.name,
      fromName: params.input.fromName,
      fromEmail,
      replyToEmail: resolveReplyTo(fromEmail, params.input.replyToEmail),
      companyName: params.input.companyName || null,
      mailingAddress: params.input.mailingAddress || null,
      isDefault: makeDefault,
    },
  });

  await writeAuditLog({
    action: "brand.created",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "brand",
    resourceId: brand.id,
    metadata: { name: brand.name },
  });

  return brand;
}

export async function updateBrand(params: {
  organizationId: string;
  userId: string;
  brandId: string;
  input: BrandUpdate;
}) {
  const existing = await getBrand(params.organizationId, params.brandId);

  if (params.input.name && params.input.name !== existing.name) {
    const duplicate = await prisma.brand.findUnique({
      where: {
        organizationId_name: {
          organizationId: params.organizationId,
          name: params.input.name,
        },
      },
    });
    if (duplicate) throw new ValidationError("A brand with this name already exists");
  }

  if (params.input.isDefault === true) {
    await unsetDefaultBrands(params.organizationId, params.brandId);
  }

  const fromEmail = params.input.fromEmail?.trim() ?? existing.fromEmail;
  const replyRaw =
    params.input.replyToEmail !== undefined
      ? params.input.replyToEmail
      : existing.replyToEmail;

  const brand = await prisma.brand.update({
    where: { id: params.brandId },
    data: {
      name: params.input.name,
      fromName: params.input.fromName,
      fromEmail: params.input.fromEmail,
      replyToEmail: resolveReplyTo(fromEmail, replyRaw),
      companyName:
        params.input.companyName === undefined ? undefined : params.input.companyName || null,
      mailingAddress:
        params.input.mailingAddress === undefined ? undefined : params.input.mailingAddress || null,
      isDefault: params.input.isDefault,
    },
  });

  await writeAuditLog({
    action: "brand.updated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "brand",
    resourceId: brand.id,
  });

  return brand;
}

export async function deleteBrand(params: {
  organizationId: string;
  userId: string;
  brandId: string;
}) {
  const brand = await getBrand(params.organizationId, params.brandId);
  const wasDefault = brand.isDefault;

  await prisma.brand.delete({ where: { id: params.brandId } });

  if (wasDefault) {
    const next = await prisma.brand.findFirst({
      where: { organizationId: params.organizationId },
      orderBy: { createdAt: "asc" },
    });
    if (next) {
      await prisma.brand.update({
        where: { id: next.id },
        data: { isDefault: true },
      });
    }
  }

  await writeAuditLog({
    action: "brand.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "brand",
    resourceId: params.brandId,
    metadata: { name: brand.name },
  });
}

export async function setDefaultBrand(params: {
  organizationId: string;
  userId: string;
  brandId: string;
}) {
  await getBrand(params.organizationId, params.brandId);
  await unsetDefaultBrands(params.organizationId);
  const brand = await prisma.brand.update({
    where: { id: params.brandId },
    data: { isDefault: true },
  });

  await writeAuditLog({
    action: "brand.default_set",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "brand",
    resourceId: brand.id,
    metadata: { name: brand.name },
  });

  return brand;
}

export async function ensureDefaultBrandFromSettings(organizationId: string) {
  const count = await prisma.brand.count({ where: { organizationId } });
  if (count > 0) return null;

  const settings = await prisma.organizationSettings.findUnique({
    where: { organizationId },
  });
  if (!settings?.fromEmail?.trim()) return null;

  const fromEmail = settings.fromEmail.trim();
  const name = settings.companyName?.trim() || "Default brand";

  return prisma.brand.create({
    data: {
      organizationId,
      name,
      fromName: settings.fromName?.trim() || name,
      fromEmail,
      replyToEmail: resolveReplyTo(fromEmail, settings.replyToEmail),
      companyName: settings.companyName || null,
      mailingAddress: settings.mailingAddress || null,
      isDefault: true,
    },
  });
}