import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { listCampaigns } from "@/server/services/campaigns";
import { CampaignsTable } from "@/components/campaigns/campaigns-table";
import type { AudienceConfig } from "@/lib/validations/campaigns";

export const instant = false;

function audienceLabel(config: unknown) {
  const audience = (config ?? {}) as Partial<AudienceConfig>;
  const parts: string[] = [];
  if (audience.includeAllSubscribed) parts.push("All subscribed");
  if (audience.listIds?.length) parts.push(`${audience.listIds.length} list(s)`);
  if (audience.segmentIds?.length) parts.push(`${audience.segmentIds.length} segment(s)`);
  if (audience.tagIds?.length) parts.push(`${audience.tagIds.length} tag(s)`);
  return parts.length ? parts.join(" · ") : "Not set";
}

async function CampaignsContent() {
  const workspace = await requireWorkspace();
  const campaigns = await listCampaigns(workspace.organizationId);

  return (
    <CampaignsTable
      campaigns={campaigns.map((campaign) => ({
        id: campaign.id,
        name: campaign.name,
        subject: campaign.subject,
        status: campaign.status,
        recipientCount: campaign.recipientCount,
        emailsSent: campaign.emailsSent,
        createdAt: campaign.createdAt.toISOString(),
        scheduledAt: campaign.scheduledAt?.toISOString() ?? null,
        audienceLabel: audienceLabel(campaign.audienceConfig),
      }))}
    />
  );
}

function CampaignsSkeleton() {
  return <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />;
}

export default function CampaignsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Campaigns</h1>
        <p className="mt-1 text-sm text-slate-500">
          Create, schedule, and monitor bulk email campaigns for this workspace.
        </p>
      </div>
      <Suspense fallback={<CampaignsSkeleton />}>
        <CampaignsContent />
      </Suspense>
    </div>
  );
}
