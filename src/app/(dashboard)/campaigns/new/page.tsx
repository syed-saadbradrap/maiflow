import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { listLists } from "@/server/services/lists";
import { listTags } from "@/server/services/tags";
import { listSegments } from "@/server/services/segments";
import { ensureDevelopmentProvider, listEmailProviders } from "@/server/services/email-providers";
import { CampaignEditor } from "@/components/campaigns/campaign-editor";

export const instant = false;

async function NewCampaignContent() {
  const workspace = await requireWorkspace();
  await ensureDevelopmentProvider(workspace.organizationId);

  const [lists, tags, segments, providers, settings] = await Promise.all([
    listLists(workspace.organizationId),
    listTags(workspace.organizationId),
    listSegments(workspace.organizationId),
    listEmailProviders(workspace.organizationId),
    prisma.organizationSettings.findUnique({
      where: { organizationId: workspace.organizationId },
    }),
  ]);

  return (
    <CampaignEditor
      mode="create"
      lists={lists.map((l) => ({ id: l.id, name: l.name }))}
      tags={tags.map((t) => ({ id: t.id, name: t.name }))}
      segments={segments.map((s) => ({ id: s.id, name: s.name }))}
      providers={providers.map((p) => ({ id: p.id, name: p.name, type: p.type }))}
      defaults={{
        fromName: settings?.fromName ?? "",
        fromEmail: settings?.fromEmail ?? "",
        replyToEmail: settings?.replyToEmail ?? "",
        timezone: settings?.timezone ?? "UTC",
      }}
    />
  );
}

export default function NewCampaignPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <NewCampaignContent />
    </Suspense>
  );
}
