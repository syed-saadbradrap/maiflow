"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { retryFailedJobAction, retryFailedQueueAction } from "@/server/actions/admin";
import type { QueueName } from "@/lib/queue";

type QueueStats = {
  name: QueueName;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: boolean;
  error?: string;
};

type FailedJob = {
  queueName: string;
  id: string | null | undefined;
  name: string;
  failedReason: string | null | undefined;
  attemptsMade: number;
  timestamp: number;
};

type ProviderRow = {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  isDefault: boolean;
  rateLimitPerSecond: number;
  dailyLimit: number | null;
  lastError: string | null;
  organization: { name: string; slug: string; status: string };
};

type CampaignRow = {
  id: string;
  name: string;
  status: string;
  emailsSent: number;
  emailsFailed: number;
  queuedCount: number;
  processedCount: number;
  organization: { name: string; slug: string };
};

export function InfrastructurePanel({
  queues,
  failedJobs,
  providers,
  campaigns,
  canWrite,
}: {
  queues: QueueStats[];
  failedJobs: FailedJob[];
  providers: ProviderRow[];
  campaigns: CampaignRow[];
  canWrite: boolean;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Sending queues</h2>
        <div className="mt-4 space-y-3">
          {queues.map((queue) => (
            <div
              key={queue.name}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3"
            >
              <div>
                <p className="font-medium text-slate-900">{queue.name}</p>
                <p className="text-sm text-slate-500">
                  {queue.error
                    ? queue.error
                    : `waiting ${queue.waiting} · active ${queue.active} · delayed ${queue.delayed} · failed ${queue.failed} · completed ${queue.completed}`}
                </p>
              </div>
              {canWrite && queue.failed > 0 ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await retryFailedQueueAction({
                        queueName: queue.name,
                        limit: 50,
                      });
                      if (!result.ok) toast.error(result.message ?? "Failed");
                      else toast.success(`Retried ${result.retried} jobs`);
                    })
                  }
                >
                  Retry failed
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Failed jobs</h2>
        <ul className="mt-4 space-y-3">
          {failedJobs.length === 0 ? (
            <li className="text-sm text-slate-500">No failed jobs.</li>
          ) : (
            failedJobs.map((job, index) => (
              <li
                key={`${job.queueName}-${job.id ?? index}`}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3"
              >
                <div>
                  <p className="font-medium text-slate-900">
                    {job.queueName} · {job.name}
                  </p>
                  <p className="text-sm text-slate-500">
                    {job.failedReason || "Unknown failure"} · attempts {job.attemptsMade}
                  </p>
                </div>
                {canWrite && job.id ? (
                  <Button
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const result = await retryFailedJobAction({
                          queueName: job.queueName as QueueName,
                          jobId: job.id!,
                        });
                        if (!result.ok) toast.error(result.message ?? "Failed");
                        else toast.success("Job retried");
                      })
                    }
                  >
                    Retry
                  </Button>
                ) : null}
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Provider configuration</h2>
        <p className="mt-1 text-sm text-slate-500">
          Secrets are never displayed. Status reflects connectivity tests only.
        </p>
        <ul className="mt-4 space-y-2 text-sm">
          {providers.map((provider) => (
            <li key={provider.id} className="border-b border-slate-100 py-2">
              <span className="font-medium text-slate-900">{provider.organization.name}</span> ·{" "}
              {provider.name} · {provider.type} · {provider.isActive ? "active" : "inactive"} · rate{" "}
              {provider.rateLimitPerSecond}/s
              {provider.dailyLimit ? ` · daily ${provider.dailyLimit}` : ""}
              {provider.lastError ? ` · ${provider.lastError}` : ""}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Campaign monitoring</h2>
        <ul className="mt-4 space-y-2 text-sm">
          {campaigns.length === 0 ? (
            <li className="text-slate-500">No active/queued campaigns.</li>
          ) : (
            campaigns.map((campaign) => (
              <li key={campaign.id} className="flex justify-between gap-3 border-b border-slate-100 py-2">
                <span>
                  {campaign.organization.name} · {campaign.name} · {campaign.status}
                </span>
                <span className="text-slate-500">
                  queued {campaign.queuedCount} · processed {campaign.processedCount} · sent{" "}
                  {campaign.emailsSent} · failed {campaign.emailsFailed}
                </span>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
