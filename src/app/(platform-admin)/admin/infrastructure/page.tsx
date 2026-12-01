import {
  hasPlatformPermission,
  requirePlatformPermission,
} from "@/lib/auth/platform-admin";
import {
  getQueueHealthSummary,
  listCampaignMonitoring,
  listFailedJobs,
  listPlatformProviders,
} from "@/server/services/admin-infrastructure";
import { InfrastructurePanel } from "@/components/admin/infrastructure-panel";

export const instant = false;

export default async function AdminInfrastructurePage() {
  const admin = await requirePlatformPermission("infrastructure:read");
  const [queues, failedJobs, providers, campaigns] = await Promise.all([
    getQueueHealthSummary(),
    listFailedJobs({ limit: 50 }),
    listPlatformProviders(),
    listCampaignMonitoring({ limit: 50 }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Email infrastructure</h1>
        <p className="mt-1 text-sm text-slate-500">
          Providers, sending queues, failed jobs, and live campaign monitoring.
        </p>
      </div>
      <InfrastructurePanel
        canWrite={hasPlatformPermission(admin.platformRole, "infrastructure:write")}
        queues={queues.queues}
        failedJobs={failedJobs.map((job) => ({
          queueName: job.queueName,
          id: job.id ?? null,
          name: job.name,
          failedReason: job.failedReason,
          attemptsMade: job.attemptsMade,
          timestamp: job.timestamp,
        }))}
        providers={providers}
        campaigns={campaigns.map((campaign) => ({
          id: campaign.id,
          name: campaign.name,
          status: campaign.status,
          emailsSent: campaign.emailsSent,
          emailsFailed: campaign.emailsFailed,
          queuedCount: campaign.queuedCount,
          processedCount: campaign.processedCount,
          organization: campaign.organization,
        }))}
      />
    </div>
  );
}
