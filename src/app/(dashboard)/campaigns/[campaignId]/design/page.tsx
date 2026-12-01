import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { getCampaign } from "@/server/services/campaigns";
import { createEmptyDocument, isEmailDocument } from "@/lib/email-designer/document";
import { importHtmlToDocument } from "@/lib/email-designer/render";
import { CampaignDesignerClient } from "@/components/email-designer/campaign-designer-client";

export const instant = false;

async function CampaignDesignContent({ campaignId }: { campaignId: string }) {
  const workspace = await requireWorkspace();
  let campaign;
  try {
    campaign = await getCampaign(workspace.organizationId, campaignId);
  } catch {
    notFound();
  }

  if (!["draft", "scheduled", "paused", "failed"].includes(campaign.status)) {
    notFound();
  }

  const initialDocument = isEmailDocument(campaign.editorJson)
    ? campaign.editorJson
    : campaign.htmlContent
      ? importHtmlToDocument(campaign.htmlContent)
      : createEmptyDocument({
          preheader: campaign.previewText ?? "",
        });

  return (
    <CampaignDesignerClient
      campaignId={campaign.id}
      title={`${campaign.name} · Design`}
      initialDocument={initialDocument}
      initialSubject={campaign.subject}
      initialPreviewText={campaign.previewText}
    />
  );
}

export default async function CampaignDesignPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <CampaignDesignContent campaignId={campaignId} />
    </Suspense>
  );
}
