import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";
import {
  createEmptyLandingDocument,
  isLandingPageDocument,
  slugify,
  validateLandingPageDocument,
} from "@/lib/landing-pages/document";
import type { LandingPageDocument } from "@/lib/landing-pages/types";
import type { LandingPageInput } from "@/lib/validations/landing-pages";
import { isSignupFormDocument } from "@/lib/signup-forms/document";

function asPageDocument(value: unknown): LandingPageDocument {
  if (!isLandingPageDocument(value)) throw new ValidationError("Invalid landing page document");
  return value;
}

export async function listLandingPages(organizationId: string) {
  return prisma.landingPage.findMany({
    where: { organizationId },
    orderBy: { updatedAt: "desc" },
    include: {
      signupForm: { select: { id: true, name: true, status: true } },
    },
  });
}

export async function getLandingPage(organizationId: string, pageId: string) {
  const page = await prisma.landingPage.findFirst({
    where: { id: pageId, organizationId },
    include: {
      signupForm: true,
    },
  });
  if (!page) throw new NotFoundError("Landing page not found");
  return page;
}

export async function createLandingPage(params: {
  organizationId: string;
  userId: string;
  input: LandingPageInput;
}) {
  const pageJson = asPageDocument(params.input.pageJson ?? createEmptyLandingDocument());
  const errors = validateLandingPageDocument(pageJson);
  if (errors.length) throw new ValidationError(errors.join("; "));
  const slug = slugify(params.input.slug || params.input.name);

  if (params.input.signupFormId) {
    const form = await prisma.signupForm.findFirst({
      where: { id: params.input.signupFormId, organizationId: params.organizationId },
    });
    if (!form) throw new ValidationError("Signup form not found in this workspace");
  }

  try {
    const page = await prisma.landingPage.create({
      data: {
        organizationId: params.organizationId,
        createdById: params.userId,
        name: params.input.name,
        slug,
        status: "draft",
        pageJson: pageJson as unknown as Prisma.InputJsonValue,
        seoTitle: params.input.seoTitle || params.input.name,
        metaDescription: params.input.metaDescription || null,
        ogImage: params.input.ogImage || null,
        signupFormId: params.input.signupFormId || null,
      },
    });
    await writeAuditLog({
      action: "landing_page.created",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "landing_page",
      resourceId: page.id,
    });
    return page;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "P2002") {
      throw new ValidationError("A landing page with this slug already exists");
    }
    throw error;
  }
}

export async function updateLandingPage(params: {
  organizationId: string;
  userId: string;
  pageId: string;
  input: Partial<LandingPageInput>;
}) {
  await getLandingPage(params.organizationId, params.pageId);

  let pageJson = params.input.pageJson;
  if (pageJson !== undefined) {
    const doc = asPageDocument(pageJson);
    const errors = validateLandingPageDocument(doc);
    if (errors.length) throw new ValidationError(errors.join("; "));
    pageJson = doc;
  }

  if (params.input.signupFormId) {
    const form = await prisma.signupForm.findFirst({
      where: { id: params.input.signupFormId, organizationId: params.organizationId },
    });
    if (!form) throw new ValidationError("Signup form not found in this workspace");
  }

  try {
    const page = await prisma.landingPage.update({
      where: { id: params.pageId },
      data: {
        name: params.input.name,
        slug: params.input.slug ? slugify(params.input.slug) : undefined,
        pageJson:
          pageJson === undefined ? undefined : (pageJson as Prisma.InputJsonValue),
        seoTitle: params.input.seoTitle === undefined ? undefined : params.input.seoTitle || null,
        metaDescription:
          params.input.metaDescription === undefined
            ? undefined
            : params.input.metaDescription || null,
        ogImage: params.input.ogImage === undefined ? undefined : params.input.ogImage || null,
        signupFormId:
          params.input.signupFormId === undefined ? undefined : params.input.signupFormId || null,
      },
    });
    await writeAuditLog({
      action: "landing_page.updated",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "landing_page",
      resourceId: page.id,
    });
    return page;
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "P2002") {
      throw new ValidationError("A landing page with this slug already exists");
    }
    throw error;
  }
}

export async function publishLandingPage(params: {
  organizationId: string;
  userId: string;
  pageId: string;
}) {
  const existing = await getLandingPage(params.organizationId, params.pageId);
  const doc = asPageDocument(existing.pageJson ?? createEmptyLandingDocument());
  const errors = validateLandingPageDocument(doc);
  if (errors.length) throw new ValidationError(errors.join("; "));

  const page = await prisma.landingPage.update({
    where: { id: params.pageId },
    data: {
      status: "published",
      publishedAt: new Date(),
      pageJson: doc as unknown as Prisma.InputJsonValue,
    },
  });
  await writeAuditLog({
    action: "landing_page.published",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "landing_page",
    resourceId: page.id,
  });
  return page;
}

export async function unpublishLandingPage(params: {
  organizationId: string;
  userId: string;
  pageId: string;
}) {
  const result = await prisma.landingPage.updateMany({
    where: { id: params.pageId, organizationId: params.organizationId, status: "published" },
    data: { status: "draft" },
  });
  if (!result.count) throw new ValidationError("Only published pages can be unpublished");
  await writeAuditLog({
    action: "landing_page.unpublished",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "landing_page",
    resourceId: params.pageId,
  });
  return getLandingPage(params.organizationId, params.pageId);
}

export async function deleteLandingPage(params: {
  organizationId: string;
  userId: string;
  pageId: string;
}) {
  const existing = await getLandingPage(params.organizationId, params.pageId);
  if (existing.status === "published") {
    throw new ValidationError("Unpublish the landing page before deleting it");
  }
  await prisma.landingPage.delete({ where: { id: params.pageId } });
  await writeAuditLog({
    action: "landing_page.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "landing_page",
    resourceId: params.pageId,
  });
}

export async function getPublishedLandingPage(orgSlug: string, pageSlug: string) {
  const organization = await prisma.organization.findUnique({ where: { slug: orgSlug } });
  if (!organization) throw new NotFoundError("Page not found");

  const page = await prisma.landingPage.findFirst({
    where: {
      organizationId: organization.id,
      slug: pageSlug,
      status: "published",
    },
    include: { signupForm: true },
  });
  if (!page) throw new NotFoundError("Page not found");

  const formDocument =
    page.signupForm && isSignupFormDocument(page.signupForm.formJson)
      ? page.signupForm.formJson
      : null;

  return {
    organization,
    page,
    formDocument,
    formId:
      page.signupForm?.status === "published"
        ? page.signupForm.id
        : null,
  };
}
