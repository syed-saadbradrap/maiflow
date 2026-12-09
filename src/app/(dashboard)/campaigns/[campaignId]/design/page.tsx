import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { getCampaign } from "@/server/services/campaigns";
import { createEmptyDocument, isEmailDocument } from "@/lib/email-designer/document";
import {
  importHtmlToDocument,
  isSingleHtmlBlockDocument,
} from "@/lib/email-designer/render";
import type { EmailDocument } from "@/lib/email-designer/types";
import { CampaignDesignerClient } from "@/components/email-designer/campaign-designer-client";

export const instant = false;

function resolveInitialDocument(params: {
  editorJson: unknown;
  htmlContent: string | null;
  previewText: string | null;
}): EmailDocument {
  if (isEmailDocument(params.editorJson)) {
    if (isSingleHtmlBlockDocument(params.editorJson)) {
      const htmlBlock = params.editorJson.blocks[0];
      if (htmlBlock?.type === "html") {
        const converted = importHtmlToDocument(htmlBlock.content);
        return {
          ...converted,
          settings: { ...converted.settings, ...params.editorJson.settings },
        };
      }
    }
    return params.editorJson;
  }

  if (params.htmlContent) {
    const converted = importHtmlToDocument(params.htmlContent);
    return {
      ...converted,
      settings: {
        ...converted.settings,
        preheader: params.previewText ?? converted.settings.preheader,
      },
    };
  }

  return createEmptyDocument({
    preheader: params.previewText ?? "",
  });
}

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

  const initialDocument = resolveInitialDocument({
    editorJson: campaign.editorJson,
    htmlContent: campaign.htmlContent,
    previewText: campaign.previewText,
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
