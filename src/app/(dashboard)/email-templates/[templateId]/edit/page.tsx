import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { getTemplate } from "@/server/services/templates";
import { TemplateDesignerClient } from "@/components/email-designer/template-designer-client";

export const instant = false;

async function TemplateEditorContent({ templateId }: { templateId: string }) {
  const workspace = await requireWorkspace();
  let template;
  try {
    template = await getTemplate(workspace.organizationId, templateId);
  } catch {
    notFound();
  }

  return (
    <TemplateDesignerClient
      templateId={template.id}
      title={template.name}
      initialDocument={template.editorJson}
      initialSubject={template.subject}
      initialPreviewText={template.previewText}
    />
  );
}

export default async function TemplateEditPage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const { templateId } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <TemplateEditorContent templateId={templateId} />
    </Suspense>
  );
}
