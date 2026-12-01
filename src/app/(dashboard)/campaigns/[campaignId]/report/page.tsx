import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { getCampaignReport } from "@/server/services/analytics";
import { CampaignReportView } from "@/components/reports/campaign-report";

export const instant = false;

async function ReportContent({ campaignId }: { campaignId: string }) {
  const workspace = await requireWorkspace();
  let report;
  try {
    report = await getCampaignReport(workspace.organizationId, campaignId);
  } catch {
    notFound();
  }

  return (
    <CampaignReportView
      report={{
        campaign: {
          ...report.campaign,
          sentAt: report.campaign.sentAt?.toISOString() ?? null,
        },
        links: report.links,
        recentEvents: report.recentEvents.map((event) => ({
          id: event.id,
          type: event.type,
          isUnique: event.isUnique,
          url: event.url,
          createdAt: event.createdAt.toISOString(),
        })),
        privacyNote: report.privacyNote,
      }}
    />
  );
}

export default async function CampaignReportPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <ReportContent campaignId={campaignId} />
    </Suspense>
  );
}
