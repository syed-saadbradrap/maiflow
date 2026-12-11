import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { getCampaign, getCampaignProgress } from "@/server/services/campaigns";
import { ensureDevelopmentProvider, listEmailProviders } from "@/server/services/email-providers";
import { CampaignDetail } from "@/components/campaigns/campaign-detail";

export const instant = false;

async function CampaignDetailContent({ campaignId }: { campaignId: string }) {
  const workspace = await requireWorkspace();
  await ensureDevelopmentProvider(workspace.organizationId);

  let campaign;
  try {
    campaign = await getCampaign(workspace.organizationId, campaignId);
  } catch {
    notFound();
  }

  const [providers, settings, progress] = await Promise.all([
    listEmailProviders(workspace.organizationId),
    prisma.organizationSettings.findUnique({
      where: { organizationId: workspace.organizationId },
    }),
    getCampaignProgress(workspace.organizationId, campaignId),
  ]);

  return (
    <CampaignDetail
      campaign={{
        id: campaign.id,
        name: campaign.name,
        subject: campaign.subject,
        previewText: campaign.previewText,
        fromName: campaign.fromName,
        fromEmail: campaign.fromEmail,
        replyToEmail: campaign.replyToEmail,
        status: campaign.status,
        htmlContent: campaign.htmlContent,
        timezone: campaign.timezone,
        scheduledAt: campaign.scheduledAt?.toISOString() ?? null,
        recipientCount: campaign.recipientCount,
        processedCount: campaign.processedCount,
        emailsSent: campaign.emailsSent,
        emailsFailed: campaign.emailsFailed,
        skippedCount: campaign.skippedCount,
        createdAt: campaign.createdAt.toISOString(),
        providerConfig: campaign.providerConfig,
        recipients: campaign.recipients.map((recipient) => ({
          id: recipient.id,
          email: recipient.email,
          status: recipient.status,
          skipReason: recipient.skipReason,
          attempts: recipient.attempts,
          lastError: recipient.lastError,
          sentAt: recipient.sentAt?.toISOString() ?? null,
          openedAt: recipient.openedAt?.toISOString() ?? null,
          openCount: recipient.openCount,
          clickedAt: recipient.clickedAt?.toISOString() ?? null,
          clickCount: recipient.clickCount,
        })),
      }}
      providers={providers.map((p) => ({ id: p.id, name: p.name, type: p.type }))}
      mailingAddressConfigured={Boolean(settings?.mailingAddress)}
      initialProgress={{
        ...progress,
        sendStartedAt: progress.sendStartedAt?.toISOString() ?? null,
        sendCompletedAt: progress.sendCompletedAt?.toISOString() ?? null,
      }}
    />
  );
}

export default async function CampaignPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <CampaignDetailContent campaignId={campaignId} />
    </Suspense>
  );
}
