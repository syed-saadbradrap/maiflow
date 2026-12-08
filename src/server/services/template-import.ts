import { prisma } from "@/lib/db/prisma";
import { ValidationError } from "@/lib/errors";
import { importHtmlToDocument, renderEmailHtml } from "@/lib/email-designer/render";
import {
  extractTemplatesFromZip,
  isHtmlFileName,
  isImageFileName,
  parseHtmlTemplate,
  rewriteRelativeImageUrls,
  uniqueTemplateName,
  type ParsedTemplateFile,
} from "@/lib/email-designer/mailchimp-import";
import { writeAuditLog } from "@/server/audit";
import { uploadAsset } from "@/server/services/assets";
import type { EmailTemplateCategory, Prisma } from "@prisma/client";

export const MAX_TEMPLATE_IMPORT_FILES = 40;
export const MAX_TEMPLATE_HTML_BYTES = 2 * 1024 * 1024;
export const MAX_TEMPLATE_ZIP_BYTES = 25 * 1024 * 1024;
export const MAX_TEMPLATES_PER_IMPORT = 50;

export type TemplateImportDraft = {
  key: string;
  name: string;
  subject: string | null;
  previewText: string | null;
  category: EmailTemplateCategory;
  selected: boolean;
  html: string;
  sourceLabel: string;
  warnings: string[];
};

export type TemplateImportPreview = {
  drafts: TemplateImportDraft[];
  imageCount: number;
  sourceCount: number;
};

type UploadedBinary = {
  fileName: string;
  mimeType: string;
  body: Buffer;
};

function assertLimits(files: UploadedBinary[]) {
  if (files.length === 0) throw new ValidationError("Upload at least one HTML or ZIP file");
  if (files.length > MAX_TEMPLATE_IMPORT_FILES) {
    throw new ValidationError(`You can upload up to ${MAX_TEMPLATE_IMPORT_FILES} files at once`);
  }
}

function categoryOrCustom(value?: string | null): EmailTemplateCategory {
  const allowed: EmailTemplateCategory[] = [
    "newsletter",
    "promotional",
    "welcome",
    "announcement",
    "transactional",
    "simple",
    "custom",
  ];
  if (value && allowed.includes(value as EmailTemplateCategory)) {
    return value as EmailTemplateCategory;
  }
  return "custom";
}

async function parseUpload(file: UploadedBinary): Promise<{
  templates: ParsedTemplateFile[];
  images: Array<{ path: string; fileName: string; mimeType: string; body: Buffer }>;
  sourceLabel: string;
}> {
  const lower = file.fileName.toLowerCase();
  const isZip =
    lower.endsWith(".zip") ||
    file.mimeType === "application/zip" ||
    file.mimeType === "application/x-zip-compressed";

  if (isZip) {
    if (file.body.byteLength > MAX_TEMPLATE_ZIP_BYTES) {
      throw new ValidationError(`${file.fileName} is larger than 25MB`);
    }
    const extracted = await extractTemplatesFromZip(file.body);
    return {
      templates: extracted.templates.map((t) => ({
        ...t,
        key: `${file.fileName}::${t.key}`,
      })),
      images: extracted.images.map((img) => ({
        ...img,
        path: `${file.fileName}::${img.path}`,
      })),
      sourceLabel: file.fileName,
    };
  }

  if (!isHtmlFileName(file.fileName) && !file.mimeType.includes("html")) {
    throw new ValidationError(`${file.fileName} is not an HTML or ZIP template export`);
  }
  if (file.body.byteLength > MAX_TEMPLATE_HTML_BYTES) {
    throw new ValidationError(`${file.fileName} is larger than 2MB`);
  }

  const html = file.body.toString("utf8");
  const parsed = parseHtmlTemplate({
    key: file.fileName,
    fileName: file.fileName,
    html,
  });
  return { templates: [parsed], images: [], sourceLabel: file.fileName };
}

/**
 * Parse uploaded Mailchimp-style HTML/ZIP files into editable draft rows (no DB writes yet).
 */
export async function previewTemplateImports(files: UploadedBinary[]): Promise<TemplateImportPreview> {
  assertLimits(files);

  const drafts: TemplateImportDraft[] = [];
  const usedNames = new Set<string>();
  let imageCount = 0;
  let sourceCount = 0;

  for (const file of files) {
    sourceCount += 1;
    const parsed = await parseUpload(file);
    imageCount += parsed.images.length;

    // Keep images on drafts via rewritten HTML when importing later — preview stores raw first.
    // For ZIP previews we stash image map in memory only during confirm; here we attach
    // unresolved refs as warnings.
    for (const template of parsed.templates) {
      const warnings: string[] = [];
      if (template.imageRefs.length > 0 && parsed.images.length === 0) {
        warnings.push(
          `${template.imageRefs.length} relative image path(s) found — upload a ZIP that includes those images.`,
        );
      }
      if (parsed.images.length > 0) {
        warnings.push(`${parsed.images.length} image(s) in ZIP will upload with this import.`);
      }

      const name = uniqueTemplateName(template.name, usedNames);
      drafts.push({
        key: template.key,
        name,
        subject: template.subject,
        previewText: template.previewText,
        category: "custom",
        selected: true,
        html: template.html,
        sourceLabel: parsed.sourceLabel,
        warnings,
      });
    }
  }

  if (drafts.length === 0) {
    throw new ValidationError("No HTML templates found in the upload");
  }
  if (drafts.length > MAX_TEMPLATES_PER_IMPORT) {
    throw new ValidationError(`Too many templates (${drafts.length}). Max is ${MAX_TEMPLATES_PER_IMPORT}.`);
  }

  return { drafts, imageCount, sourceCount };
}

export async function importTemplatesFromUploads(params: {
  organizationId: string;
  userId: string;
  files: UploadedBinary[];
  selections: Array<{
    key: string;
    name: string;
    subject?: string | null;
    previewText?: string | null;
    category?: string | null;
    selected: boolean;
  }>;
}) {
  assertLimits(params.files);
  const selected = params.selections.filter((row) => row.selected);
  if (selected.length === 0) throw new ValidationError("Select at least one template to import");
  if (selected.length > MAX_TEMPLATES_PER_IMPORT) {
    throw new ValidationError(`You can import up to ${MAX_TEMPLATES_PER_IMPORT} templates at once`);
  }

  const selectionByKey = new Map(selected.map((row) => [row.key, row]));
  const existingNames = new Set(
    (
      await prisma.emailTemplate.findMany({
        where: { organizationId: params.organizationId },
        select: { name: true },
      })
    ).map((row) => row.name.toLowerCase()),
  );

  const created: Array<{ id: string; name: string }> = [];
  const skipped: Array<{ key: string; reason: string }> = [];
  const usedNames = new Set(existingNames);

  for (const file of params.files) {
    const parsed = await parseUpload(file);
    const urlByPath = new Map<string, string>();

    // Upload images once per ZIP, keyed by several path variants for rewrite.
    for (const image of parsed.images) {
      if (!isImageFileName(image.fileName)) continue;
      try {
        const asset = await uploadAsset({
          organizationId: params.organizationId,
          userId: params.userId,
          fileName: image.fileName,
          mimeType: image.mimeType,
          body: image.body,
        });
        const originalPath = image.path.includes("::") ? image.path.split("::").slice(1).join("::") : image.path;
        urlByPath.set(originalPath, asset.url);
        urlByPath.set(originalPath.toLowerCase(), asset.url);
        urlByPath.set(image.fileName, asset.url);
        urlByPath.set(image.fileName.toLowerCase(), asset.url);
      } catch {
        // Skip broken/non-image binaries; HTML can still import with original paths.
      }
    }

    for (const template of parsed.templates) {
      const selection = selectionByKey.get(template.key);
      if (!selection) {
        skipped.push({ key: template.key, reason: "Not selected" });
        continue;
      }

      const htmlPath = template.key.includes("::") ? template.key.split("::").slice(1).join("::") : template.key;
      let html = template.html;
      if (urlByPath.size > 0) {
        html = rewriteRelativeImageUrls(html, htmlPath, urlByPath);
      }

      const document = importHtmlToDocument(html);
      const rendered = renderEmailHtml(document);
      const name = uniqueTemplateName(selection.name.trim() || template.name, usedNames);

      try {
        const row = await prisma.emailTemplate.create({
          data: {
            organizationId: params.organizationId,
            createdById: params.userId,
            name,
            description: `Imported from ${parsed.sourceLabel}`,
            subject: selection.subject?.trim() || template.subject,
            previewText: selection.previewText?.trim() || template.previewText,
            category: categoryOrCustom(selection.category),
            htmlContent: rendered || html,
            editorJson: document as unknown as Prisma.InputJsonValue,
          },
        });
        created.push({ id: row.id, name: row.name });
        await writeAuditLog({
          action: "template.imported",
          organizationId: params.organizationId,
          userId: params.userId,
          resourceType: "email_template",
          resourceId: row.id,
          metadata: { source: parsed.sourceLabel, key: template.key },
        });
      } catch (error) {
        const message =
          error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "P2002"
            ? "Name already exists"
            : "Could not save template";
        skipped.push({ key: template.key, reason: message });
      }
    }
  }

  return {
    created,
    skipped,
    importedCount: created.length,
  };
}
