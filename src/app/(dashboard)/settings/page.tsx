import { Suspense } from "react";
import { requireWorkspacePermission } from "@/lib/auth/session";
import { hasWorkspacePermission } from "@/lib/auth/workspace-rbac";
import { prisma } from "@/lib/db/prisma";
import { ensureDevelopmentProvider, listEmailProviders } from "@/server/services/email-providers";
import { SendingSettings } from "@/components/settings/sending-settings";

export const instant = false;

async function SettingsContent() {
  const workspace = await requireWorkspacePermission("settings:read");
  const canWrite = hasWorkspacePermission(workspace.membership.role, "settings:write");
  await ensureDevelopmentProvider(workspace.organizationId);

  const [settings, providers] = await Promise.all([
    prisma.organizationSettings.findUnique({
      where: { organizationId: workspace.organizationId },
    }),
    listEmailProviders(workspace.organizationId),
  ]);

  return (
    <SendingSettings
      canWrite={canWrite}
      initialSettings={{
        fromName: settings?.fromName ?? "",
        fromEmail: settings?.fromEmail ?? "",
        replyToEmail: settings?.replyToEmail ?? "",
        companyName: settings?.companyName ?? "",
        mailingAddress: settings?.mailingAddress ?? "",
        timezone: settings?.timezone ?? "UTC",
        campaignBatchSize: settings?.campaignBatchSize ?? 100,
        campaignRatePerSecond: settings?.campaignRatePerSecond ?? 10,
        campaignWorkerConcurrency: settings?.campaignWorkerConcurrency ?? 2,
      }}
      initialProviders={providers.map((provider) => ({
        id: provider.id,
        name: provider.name,
        type: provider.type,
        isDefault: provider.isDefault,
        isActive: provider.isActive,
        rateLimitPerSecond: provider.rateLimitPerSecond,
        dailyLimit: provider.dailyLimit,
        lastTestedAt: provider.lastTestedAt?.toISOString() ?? null,
        lastError: provider.lastError,
      }))}
    />
  );
}

export default async function SettingsPage() {
  await requireWorkspacePermission("settings:read");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Sender defaults, compliance address, rate limits, and email providers.
        </p>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <a className="text-emerald-700 hover:underline" href="/settings/team">
            Team
          </a>
          <a className="text-emerald-700 hover:underline" href="/settings/audit">
            Audit log
          </a>
          <a className="text-emerald-700 hover:underline" href="/settings/billing">
            Billing
          </a>
          <a className="text-emerald-700 hover:underline" href="/settings/plans">
            Plans
          </a>
          <a className="text-emerald-700 hover:underline" href="/settings/api">
            API keys
          </a>
          <a className="text-emerald-700 hover:underline" href="/settings/webhooks">
            Webhooks
          </a>
          <a className="text-emerald-700 hover:underline" href="/settings/brands">
            Brands
          </a>
          <a className="text-emerald-700 hover:underline" href="/integrations">
            Integrations
          </a>
        </div>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}