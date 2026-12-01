"use client";

import { EmailDesigner } from "@/components/email-designer/email-designer";
import { saveTemplateDesignAction } from "@/server/actions/templates";

export function TemplateDesignerClient(props: {
  templateId: string;
  title: string;
  initialDocument?: unknown;
  initialSubject?: string | null;
  initialPreviewText?: string | null;
}) {
  return (
    <EmailDesigner
      title={props.title}
      backHref="/email-templates"
      initialDocument={props.initialDocument}
      initialSubject={props.initialSubject}
      initialPreviewText={props.initialPreviewText}
      onSave={async (payload) => saveTemplateDesignAction(props.templateId, payload)}
    />
  );
}
