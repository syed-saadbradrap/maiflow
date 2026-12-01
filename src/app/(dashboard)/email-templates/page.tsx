import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { ensureStarterTemplates, listTemplates } from "@/server/services/templates";
import { TemplateGallery } from "@/components/email-designer/template-gallery";

export const instant = false;

async function TemplatesContent() {
  const workspace = await requireWorkspace();
  await ensureStarterTemplates(workspace.organizationId, workspace.session.user.id);
  const templates = await listTemplates(workspace.organizationId);

  return (
    <TemplateGallery
      templates={templates.map((template) => ({
        id: template.id,
        name: template.name,
        description: template.description,
        category: template.category,
        subject: template.subject,
        isSystem: template.isSystem,
        updatedAt: template.updatedAt.toISOString(),
        htmlContent: template.htmlContent,
      }))}
    />
  );
}

export default function EmailTemplatesPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <TemplatesContent />
    </Suspense>
  );
}
