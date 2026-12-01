"use client";

import { EmailDesigner } from "@/components/email-designer/email-designer";
import { saveCampaignDesignAction } from "@/server/actions/templates";

export function CampaignDesignerClient(props: {
  campaignId: string;
  title: string;
  initialDocument?: unknown;
  initialSubject?: string | null;
  initialPreviewText?: string | null;
}) {
  return (
    <EmailDesigner
      title={props.title}
      backHref={`/campaigns/${props.campaignId}`}
      initialDocument={props.initialDocument}
      initialSubject={props.initialSubject}
      initialPreviewText={props.initialPreviewText}
      onSave={async (payload) => saveCampaignDesignAction(props.campaignId, payload)}
    />
  );
}
