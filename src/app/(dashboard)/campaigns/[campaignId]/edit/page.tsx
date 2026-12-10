import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { getCampaign } from "@/server/services/campaigns";
import { listLists } from "@/server/services/lists";
import { listTags } from "@/server/services/tags";
import { listSegments } from "@/server/services/segments";
import { ensureDevelopmentProvider, listEmailProviders } from "@/server/services/email-providers";
import { ensureDefaultBrandFromSettings, listBrands } from "@/server/services/brands";
import { CampaignEditor } from "@/components/campaigns/campaign-editor";
import type { AudienceConfig } from "@/lib/validations/campaigns";

export const instant = false;

function defaultAudience(): AudienceConfig {
  return {
    listIds: [],
    segmentIds: [],
    tagIds: [],
    excludeListIds: [],
    includeAllSubscribed: false,
  };
}

async function EditCampaignContent({ campaignId }: { campaignId: string }) {
  const workspace = await requireWorkspace();
  await ensureDevelopmentProvider(workspace.organizationId);
  await ensureDefaultBrandFromSettings(workspace.organizationId);

  let campaign;
  try {
    campaign = await getCampaign(workspace.organizationId, campaignId);
  } catch {
    notFound();
  }

  if (!["draft", "scheduled", "paused", "failed"].includes(campaign.status)) {
    notFound();
  }

  const [lists, tags, segments, brands, providers, settings] = await Promise.all([
    listLists(workspace.organizationId),
    listTags(workspace.organizationId),
    listSegments(workspace.organizationId, { withCounts: false }),
    listBrands(workspace.organizationId),
    listEmailProviders(workspace.organizationId),
    prisma.organizationSettings.findUnique({
      where: { organizationId: workspace.organizationId },
    }),
  ]);

  const audienceConfig = {
    ...defaultAudience(),
    ...((campaign.audienceConfig as AudienceConfig | null) ?? {}),
  };

  return (
    <CampaignEditor
      mode="edit"
      campaignId={campaign.id}
      lists={lists.map((l) => ({ id: l.id, name: l.name }))}
      tags={tags.map((t) => ({ id: t.id, name: t.name }))}
      segments={segments.map((s) => ({ id: s.id, name: s.name }))}
      brands={brands.map((b) => ({
        id: b.id,
        name: b.name,
        fromName: b.fromName,
        fromEmail: b.fromEmail,
        replyToEmail: b.replyToEmail,
        isDefault: b.isDefault,
      }))}
      providers={providers.map((p) => ({ id: p.id, name: p.name, type: p.type }))}
      defaults={{
        fromName: settings?.fromName ?? "",
        fromEmail: settings?.fromEmail ?? "",
        replyToEmail: settings?.replyToEmail ?? "",
        timezone: settings?.timezone ?? "UTC",
      }}
      initial={{
        name: campaign.name,
        subject: campaign.subject ?? "",
        previewText: campaign.previewText ?? "",
        fromName: campaign.fromName ?? settings?.fromName ?? "",
        fromEmail: campaign.fromEmail ?? settings?.fromEmail ?? "",
        replyToEmail: campaign.replyToEmail ?? settings?.replyToEmail ?? "",
        brandId: campaign.brandId,
        htmlContent: campaign.htmlContent ?? "",
        textContent: campaign.textContent ?? "",
        timezone: campaign.timezone,
        providerConfigId: campaign.providerConfigId,
        audienceConfig,
      }}
    />
  );
}

export default async function EditCampaignPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <EditCampaignContent campaignId={campaignId} />
    </Suspense>
  );
}
