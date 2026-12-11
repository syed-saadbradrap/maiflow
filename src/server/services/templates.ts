import type { EmailTemplateCategory, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { writeAuditLog } from "@/server/audit";
import { renderEmailHtml } from "@/lib/email-designer/render";
import { documentToPlainText, isEmailDocument } from "@/lib/email-designer/document";
import { getStarterTemplates } from "@/lib/email-designer/starters";
import type { TemplateInput } from "@/lib/validations/email-designer";
import type { EmailDocument } from "@/lib/email-designer/types";

function asDocument(value: unknown): EmailDocument {
  if (!isEmailDocument(value)) {
    throw new ValidationError("Invalid editor document");
  }
  return value;
}

export async function listTemplates(organizationId: string, category?: string) {
  // Omit editorJson — gallery only needs a compact html preview, not the full document tree.
  return prisma.emailTemplate.findMany({
    where: {
      organizationId,
      isArchived: false,
      ...(category ? { category: category as EmailTemplateCategory } : {}),
    },
    orderBy: [{ isSystem: "desc" }, { updatedAt: "desc" }],
    select: {
      id: true,
      name: true,
      description: true,
      subject: true,
      previewText: true,
      htmlContent: true,
      thumbnailUrl: true,
      category: true,
      isSystem: true,
      isArchived: true,
      createdById: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function getTemplate(organizationId: string, templateId: string) {
  const template = await prisma.emailTemplate.findFirst({
    where: { id: templateId, organizationId },
  });
  if (!template) throw new NotFoundError("Template not found");
  return template;
}

export async function ensureStarterTemplates(organizationId: string, userId?: string) {
  const existing = await prisma.emailTemplate.count({
    where: { organizationId, isSystem: true },
  });
  if (existing > 0) return;

  const starters = getStarterTemplates();
  for (const starter of starters) {
    const html = renderEmailHtml(starter.document);
    await prisma.emailTemplate.create({
      data: {
        organizationId,
        name: starter.name,
        description: starter.description,
        subject: starter.subject,
        previewText: starter.previewText,
        category: starter.category,
        isSystem: true,
        htmlContent: html,
        editorJson: starter.document as unknown as Prisma.InputJsonValue,
        createdById: userId,
      },
    });
  }
}

export async function createTemplate(params: {
  organizationId: string;
  userId: string;
  input: TemplateInput;
}) {
  const document = asDocument(params.input.editorJson);
  const html = params.input.htmlContent || renderEmailHtml(document);

  try {
    const template = await prisma.emailTemplate.create({
      data: {
        organizationId: params.organizationId,
        createdById: params.userId,
        name: params.input.name,
        description: params.input.description || null,
        subject: params.input.subject || null,
        previewText: params.input.previewText || null,
        category: params.input.category,
        htmlContent: html,
        editorJson: document as unknown as Prisma.InputJsonValue,
        thumbnailUrl: params.input.thumbnailUrl || null,
      },
    });

    await writeAuditLog({
      action: "template.created",
      organizationId: params.organizationId,
      userId: params.userId,
      resourceType: "email_template",
      resourceId: template.id,
    });

    return template;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      throw new ValidationError("A template with this name already exists");
    }
    throw error;
  }
}

export async function updateTemplate(params: {
  organizationId: string;
  userId: string;
  templateId: string;
  input: Partial<TemplateInput>;
}) {
  await getTemplate(params.organizationId, params.templateId);

  let html = params.input.htmlContent;
  let editorJson = params.input.editorJson;
  if (editorJson !== undefined) {
    const document = asDocument(editorJson);
    editorJson = document;
    html = html || renderEmailHtml(document);
  }

  const template = await prisma.emailTemplate.update({
    where: { id: params.templateId },
    data: {
      name: params.input.name,
      description:
        params.input.description === undefined ? undefined : params.input.description || null,
      subject: params.input.subject === undefined ? undefined : params.input.subject || null,
      previewText:
        params.input.previewText === undefined ? undefined : params.input.previewText || null,
      category: params.input.category,
      htmlContent: html,
      editorJson:
        editorJson === undefined
          ? undefined
          : (editorJson as Prisma.InputJsonValue),
      thumbnailUrl:
        params.input.thumbnailUrl === undefined ? undefined : params.input.thumbnailUrl || null,
    },
  });

  await writeAuditLog({
    action: "template.updated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "email_template",
    resourceId: template.id,
  });

  return template;
}

export async function duplicateTemplate(params: {
  organizationId: string;
  userId: string;
  templateId: string;
}) {
  const existing = await getTemplate(params.organizationId, params.templateId);
  const baseName = `${existing.name} (Copy)`;
  let name = baseName;
  let attempt = 1;
  while (
    await prisma.emailTemplate.findFirst({
      where: { organizationId: params.organizationId, name },
    })
  ) {
    attempt += 1;
    name = `${baseName} ${attempt}`;
  }

  const template = await prisma.emailTemplate.create({
    data: {
      organizationId: params.organizationId,
      createdById: params.userId,
      name,
      description: existing.description,
      subject: existing.subject,
      previewText: existing.previewText,
      category: existing.category,
      htmlContent: existing.htmlContent,
      editorJson: existing.editorJson as Prisma.InputJsonValue,
      thumbnailUrl: existing.thumbnailUrl,
      isSystem: false,
    },
  });

  await writeAuditLog({
    action: "template.duplicated",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "email_template",
    resourceId: template.id,
    metadata: { sourceTemplateId: existing.id },
  });

  return template;
}

export async function deleteTemplate(params: {
  organizationId: string;
  userId: string;
  templateId: string;
}) {
  const existing = await getTemplate(params.organizationId, params.templateId);
  if (existing.isSystem) {
    throw new ValidationError("System starter templates cannot be deleted");
  }
  await prisma.emailTemplate.delete({ where: { id: existing.id } });
  await writeAuditLog({
    action: "template.deleted",
    organizationId: params.organizationId,
    userId: params.userId,
    resourceType: "email_template",
    resourceId: params.templateId,
  });
}

export async function createTemplateFromStarter(params: {
  organizationId: string;
  userId: string;
  starterKey: string;
  name?: string;
}) {
  const starter = getStarterTemplates().find((item) => item.key === params.starterKey);
  if (!starter) throw new ValidationError("Starter template not found");

  return createTemplate({
    organizationId: params.organizationId,
    userId: params.userId,
    input: {
      name: params.name || `${starter.name} draft`,
      description: starter.description,
      subject: starter.subject,
      previewText: starter.previewText,
      category: starter.category,
      editorJson: starter.document,
      htmlContent: renderEmailHtml(starter.document),
      thumbnailUrl: null,
    },
  });
}

export function templatePlainText(editorJson: unknown, fallbackHtml: string) {
  if (isEmailDocument(editorJson)) return documentToPlainText(editorJson);
  return fallbackHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}
