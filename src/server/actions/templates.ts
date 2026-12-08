"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace, requireWorkspacePermission } from "@/lib/auth/session";
import { AppError, toErrorResponse, ValidationError } from "@/lib/errors";
import {
  designSaveSchema,
  templateInputSchema,
  templateUpdateSchema,
  testEmailSchema,
} from "@/lib/validations/email-designer";
import {
  createTemplate,
  createTemplateFromStarter,
  deleteTemplate,
  duplicateTemplate,
  ensureStarterTemplates,
  getTemplate,
  listTemplates,
  updateTemplate,
} from "@/server/services/templates";
import {
  importTemplatesFromUploads,
  previewTemplateImports,
} from "@/server/services/template-import";
import { deleteAsset, listAssets } from "@/server/services/assets";
import { saveCampaignDesign, sendTestEmail, getCampaign } from "@/server/services/campaigns";
import { z } from "zod";

function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}

function revalidateDesigner(paths: string[] = []) {
  // Skip gallery/list paths — client owns those tables.
  for (const path of paths) revalidatePath(path);
}

export async function listTemplatesAction(category?: string) {
  try {
    const workspace = await requireWorkspace();
    await ensureStarterTemplates(workspace.organizationId, workspace.session.user.id);
    const data = await listTemplates(workspace.organizationId, category);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function getTemplateAction(templateId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await getTemplate(workspace.organizationId, templateId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createTemplateAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = templateInputSchema.parse(raw);
    const data = await createTemplate({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      input,
    });
    revalidateDesigner([`/email-templates/${data.id}/edit`]);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateTemplateAction(templateId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = templateUpdateSchema.parse(raw);
    const data = await updateTemplate({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      templateId,
      input,
    });
    revalidateDesigner([`/email-templates/${templateId}/edit`]);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function duplicateTemplateAction(templateId: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await duplicateTemplate({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      templateId,
    });
    revalidateDesigner([`/email-templates/${data.id}/edit`]);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteTemplateAction(templateId: string) {
  try {
    const workspace = await requireWorkspace();
    await deleteTemplate({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      templateId,
    });
    revalidateDesigner();
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function createFromStarterAction(starterKey: string, name?: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await createTemplateFromStarter({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      starterKey,
      name,
    });
    revalidateDesigner([`/email-templates/${data.id}/edit`]);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function saveTemplateDesignAction(templateId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = designSaveSchema.parse(raw);
    const data = await updateTemplate({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      templateId,
      input: {
        editorJson: input.editorJson,
        htmlContent: input.htmlContent,
        subject: input.subject,
        previewText: input.previewText,
      },
    });
    revalidateDesigner([`/email-templates/${templateId}/edit`]);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function saveCampaignDesignAction(campaignId: string, raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = designSaveSchema.parse(raw);
    const data = await saveCampaignDesign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
      editorJson: input.editorJson,
      htmlContent: input.htmlContent,
      textContent: input.textContent,
      subject: input.subject,
      previewText: input.previewText,
      templateId: input.templateId,
    });
    revalidateDesigner([`/campaigns/${campaignId}`, `/campaigns/${campaignId}/design`]);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function sendDesignTestEmailAction(raw: unknown) {
  try {
    const workspace = await requireWorkspace();
    const input = testEmailSchema.parse(raw);
    const data = await sendTestEmail({
      organizationId: workspace.organizationId,
      toEmail: input.toEmail,
      subject: input.subject,
      htmlContent: input.htmlContent,
    });
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function listAssetsAction() {
  try {
    const workspace = await requireWorkspace();
    const data = await listAssets(workspace.organizationId);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function deleteAssetAction(assetId: string) {
  try {
    const workspace = await requireWorkspace();
    await deleteAsset({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      assetId,
    });
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function applyTemplateToCampaignAction(campaignId: string, templateId: string) {
  try {
    const workspace = await requireWorkspace();
    const template = await getTemplate(workspace.organizationId, templateId);
    await getCampaign(workspace.organizationId, campaignId);
    const data = await saveCampaignDesign({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      campaignId,
      editorJson: template.editorJson,
      htmlContent: template.htmlContent,
      subject: template.subject,
      previewText: template.previewText,
      templateId: template.id,
    });
    revalidateDesigner([`/campaigns/${campaignId}/design`, `/campaigns/${campaignId}/edit`]);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function createBlankTemplateAction(name?: string) {
  try {
    const workspace = await requireWorkspace();
    const data = await createTemplate({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      input: templateInputSchema.parse({
        name: name || `Untitled ${new Date().toLocaleString()}`,
        category: "custom",
        editorJson: {
          version: 1,
          settings: {
            contentWidth: 600,
            backgroundColor: "#f4f4f5",
            contentBackgroundColor: "#ffffff",
            fontFamily: "Arial, Helvetica, sans-serif",
            textColor: "#0f172a",
            linkColor: "#059669",
            preheader: "",
          },
          blocks: [],
        },
        htmlContent: "<p></p>",
      }),
    });
    revalidateDesigner([`/email-templates/${data.id}/edit`]);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

const templateImportSelectionSchema = z.array(
  z.object({
    key: z.string().min(1),
    name: z.string().trim().min(1).max(160),
    subject: z.string().trim().max(200).nullable().optional(),
    previewText: z.string().trim().max(250).nullable().optional(),
    category: z
      .enum([
        "newsletter",
        "promotional",
        "welcome",
        "announcement",
        "transactional",
        "simple",
        "custom",
      ])
      .optional()
      .nullable(),
    selected: z.boolean(),
  }),
);

async function readTemplateImportFiles(formData: FormData) {
  const files = formData
    .getAll("files")
    .filter((value): value is File => typeof File !== "undefined" && value instanceof File);

  if (files.length === 0) {
    throw new ValidationError("Choose one or more .html / .htm / .zip files");
  }

  const binaries = [];
  for (const file of files) {
    const body = Buffer.from(await file.arrayBuffer());
    binaries.push({
      fileName: file.name || "template.html",
      mimeType: file.type || "application/octet-stream",
      body,
    });
  }
  return binaries;
}

export async function previewTemplateImportAction(formData: FormData) {
  try {
    await requireWorkspacePermission("templates:write");
    const files = await readTemplateImportFiles(formData);
    const data = await previewTemplateImports(files);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}

export async function confirmTemplateImportAction(formData: FormData) {
  try {
    const workspace = await requireWorkspacePermission("templates:write");
    const files = await readTemplateImportFiles(formData);
    const rawSelections = formData.get("selections");
    if (typeof rawSelections !== "string") {
      throw new ValidationError("Import selections are missing");
    }
    const selections = templateImportSelectionSchema.parse(JSON.parse(rawSelections));
    const data = await importTemplatesFromUploads({
      organizationId: workspace.organizationId,
      userId: workspace.session.user.id,
      files,
      selections,
    });
    revalidateDesigner([]);
    return { ok: true as const, data };
  } catch (error) {
    return actionError(error);
  }
}
