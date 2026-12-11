"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/utils/format";
import { exportAnalyticsCsvAction } from "@/server/actions/analytics";

export type CampaignReportData = {
  campaign: {
    id: string;
    name: string;
    subject: string | null;
    fromName: string | null;
    fromEmail: string | null;
    status: string;
    sentAt: string | null;
    queued: number;
    sent: number;
    delivered: number;
    opens: number;
    uniqueOpens: number;
    clicks: number;
    uniqueClicks: number;
    bounces: number;
    softBounces: number;
    hardBounces: number;
    unsubscribes: number;
    complaints: number;
    openRate: number;
    clickRate: number;
    bounceRate: number;
    audienceConfig: Record<string, unknown>;
  };
  links: Array<{ id: string; url: string; totalClicks: number; uniqueClicks: number }>;
  openers: Array<{
    id: string;
    email: string;
    openedAt: string | null;
    openCount: number;
    clickedAt: string | null;
    clickCount: number;
  }>;
  clickers: Array<{
    id: string;
    email: string;
    clickedAt: string | null;
    clickCount: number;
  }>;
  recentEvents: Array<{
    id: string;
    type: string;
    isUnique: boolean;
    url: string | null;
    email: string | null;
    createdAt: string;
  }>;
  privacyNote: string;
};

export function CampaignReportView({ report }: { report: CampaignReportData }) {
  const [pending, startTransition] = useTransition();
  const c = report.campaign;

  function exportReport() {
    startTransition(async () => {
      const result = await exportAnalyticsCsvAction({
        kind: "campaign",
        campaignId: c.id,
      });
      if (!result.ok || !("csv" in result)) {
        toast.error(result.message ?? "Export failed");
        return;
      }
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("Campaign report downloaded");
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold text-slate-900">{c.name}</h1>
            <Badge>{c.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Campaign report · sent {c.sentAt ? formatDateTime(c.sentAt) : "—"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link href={`/campaigns/${c.id}`}>Campaign detail</Link>
          </Button>
          <Button disabled={pending} onClick={exportReport}>
            <Download className="mr-2 h-4 w-4" />
            Download CSV
          </Button>
        </div>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        {report.privacyNote}
      </div>

      <section className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-2">
        <Info label="Subject" value={c.subject || "—"} />
        <Info label="Sender" value={`${c.fromName || "—"} <${c.fromEmail || "—"}>`} />
        <Info
          label="Audience"
          value={
            Array.isArray((c.audienceConfig as { listIds?: string[] }).listIds)
              ? `${(c.audienceConfig as { listIds?: string[] }).listIds?.length || 0} list(s)`
              : "Configured audience"
          }
        />
        <Info label="Status" value={c.status} />
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Queued" value={formatNumber(c.queued)} />
        <Stat label="Sent" value={formatNumber(c.sent)} />
        <Stat label="Delivered" value={formatNumber(c.delivered)} />
        <Stat label="Opens / unique" value={`${formatNumber(c.opens)} / ${formatNumber(c.uniqueOpens)}`} />
        <Stat label="Clicks / unique" value={`${formatNumber(c.clicks)} / ${formatNumber(c.uniqueClicks)}`} />
        <Stat label="Bounces (hard/soft)" value={`${formatNumber(c.hardBounces)} / ${formatNumber(c.softBounces)}`} />
        <Stat label="Unsubscribes" value={formatNumber(c.unsubscribes)} />
        <Stat label="Complaints" value={formatNumber(c.complaints)} />
        <Stat label="Open rate" value={formatPercent(c.openRate)} />
        <Stat label="Click rate" value={formatPercent(c.clickRate)} />
        <Stat label="Bounce rate" value={formatPercent(c.bounceRate)} />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Link analytics</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-2 py-2">URL</th>
                <th className="px-2 py-2">Total clicks</th>
                <th className="px-2 py-2">Unique clicks</th>
              </tr>
            </thead>
            <tbody>
              {report.links.length === 0 ? (
                <tr>
                  <td className="px-2 py-4 text-slate-500" colSpan={3}>
                    No tracked links yet.
                  </td>
                </tr>
              ) : (
                report.links.map((link) => (
                  <tr key={link.id} className="border-b border-slate-50">
                    <td className="max-w-xl truncate px-2 py-2 text-slate-700">{link.url}</td>
                    <td className="px-2 py-2">{formatNumber(link.totalClicks)}</td>
                    <td className="px-2 py-2">{formatNumber(link.uniqueClicks)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Who opened</h2>
        <p className="mt-1 text-xs text-slate-500">
          Recipients whose tracking pixel loaded (may include privacy proxies).
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-2 py-2">Email</th>
                <th className="px-2 py-2">First open</th>
                <th className="px-2 py-2">Opens</th>
                <th className="px-2 py-2">Clicks</th>
              </tr>
            </thead>
            <tbody>
              {report.openers.length === 0 ? (
                <tr>
                  <td className="px-2 py-4 text-slate-500" colSpan={4}>
                    No opens tracked yet. Opens appear after someone loads the email images.
                  </td>
                </tr>
              ) : (
                report.openers.map((row) => (
                  <tr key={row.id} className="border-b border-slate-50">
                    <td className="px-2 py-2 text-slate-800">{row.email}</td>
                    <td className="px-2 py-2 text-slate-600">
                      {row.openedAt ? formatDateTime(row.openedAt) : "—"}
                    </td>
                    <td className="px-2 py-2">{formatNumber(row.openCount)}</td>
                    <td className="px-2 py-2">{formatNumber(row.clickCount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Who clicked</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-2 py-2">Email</th>
                <th className="px-2 py-2">First click</th>
                <th className="px-2 py-2">Clicks</th>
              </tr>
            </thead>
            <tbody>
              {report.clickers.length === 0 ? (
                <tr>
                  <td className="px-2 py-4 text-slate-500" colSpan={3}>
                    No clicks tracked yet.
                  </td>
                </tr>
              ) : (
                report.clickers.map((row) => (
                  <tr key={row.id} className="border-b border-slate-50">
                    <td className="px-2 py-2 text-slate-800">{row.email}</td>
                    <td className="px-2 py-2 text-slate-600">
                      {row.clickedAt ? formatDateTime(row.clickedAt) : "—"}
                    </td>
                    <td className="px-2 py-2">{formatNumber(row.clickCount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Recent tracking events</h2>
        <div className="mt-3 space-y-2">
          {report.recentEvents.length === 0 ? (
            <p className="text-sm text-slate-500">No events recorded yet.</p>
          ) : (
            report.recentEvents.map((event) => (
              <div
                key={event.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2 text-sm"
              >
                <div>
                  <div className="font-medium text-slate-900">
                    {event.type}
                    {event.email ? ` · ${event.email}` : ""}
                  </div>
                  <div className="text-xs text-slate-500">
                    {formatDateTime(event.createdAt)}
                    {event.url ? ` · ${event.url}` : ""}
                  </div>
                </div>
                {event.isUnique ? <Badge variant="secondary">unique</Badge> : null}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-1 text-sm text-slate-800">{value}</div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold text-slate-900">{value}</div>
    </div>
  );
}
