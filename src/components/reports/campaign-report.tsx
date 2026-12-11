"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
    contactId: string | null;
    openedAt: string | null;
    openCount: number;
    clickedAt: string | null;
    clickCount: number;
    minutesToOpen: number | null;
  }>;
  clickers: Array<{
    id: string;
    email: string;
    contactId: string | null;
    clickedAt: string | null;
    clickCount: number;
    minutesToClick: number | null;
  }>;
  funnel: {
    sent: number;
    uniqueOpens: number;
    uniqueClicks: number;
    notOpened: number;
  };
  devices: Array<{ label: string; count: number }>;
  clients: Array<{ label: string; count: number }>;
  recentEvents: Array<{
    id: string;
    type: string;
    isUnique: boolean;
    url: string | null;
    email: string | null;
    createdAt: string;
    device: string;
    client: string;
  }>;
};

export function CampaignReportView({ report }: { report: CampaignReportData }) {
  const [pending, startTransition] = useTransition();
  const [openerQuery, setOpenerQuery] = useState("");
  const [clickerQuery, setClickerQuery] = useState("");
  const [eventFilter, setEventFilter] = useState<"all" | "open" | "click">("all");
  const c = report.campaign;
  const funnel = report.funnel;

  const filteredOpeners = useMemo(() => {
    const q = openerQuery.trim().toLowerCase();
    if (!q) return report.openers;
    return report.openers.filter((row) => row.email.toLowerCase().includes(q));
  }, [openerQuery, report.openers]);

  const filteredClickers = useMemo(() => {
    const q = clickerQuery.trim().toLowerCase();
    if (!q) return report.clickers;
    return report.clickers.filter((row) => row.email.toLowerCase().includes(q));
  }, [clickerQuery, report.clickers]);

  const filteredEvents = useMemo(() => {
    if (eventFilter === "all") return report.recentEvents;
    return report.recentEvents.filter((event) => event.type === eventFilter);
  }, [eventFilter, report.recentEvents]);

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
      downloadCsv(result.csv, result.filename);
      toast.success("Campaign report downloaded");
    });
  }

  function exportOpeners() {
    const csv = toCsv([
      ["email", "first_open", "opens", "clicks", "minutes_to_open"],
      ...report.openers.map((row) => [
        row.email,
        row.openedAt ?? "",
        String(row.openCount),
        String(row.clickCount),
        row.minutesToOpen == null ? "" : String(row.minutesToOpen),
      ]),
    ]);
    downloadCsv(csv, `campaign-${c.id}-openers.csv`);
    toast.success("Openers CSV downloaded");
  }

  function exportClickers() {
    const csv = toCsv([
      ["email", "first_click", "clicks", "minutes_to_click"],
      ...report.clickers.map((row) => [
        row.email,
        row.clickedAt ?? "",
        String(row.clickCount),
        row.minutesToClick == null ? "" : String(row.minutesToClick),
      ]),
    ]);
    downloadCsv(csv, `campaign-${c.id}-clickers.csv`);
    toast.success("Clickers CSV downloaded");
  }

  const funnelMax = Math.max(funnel.sent, 1);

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
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`/campaigns/${c.id}`}>Campaign detail</Link>
          </Button>
          <Button variant="outline" onClick={exportOpeners}>
            <Download className="mr-2 h-4 w-4" />
            Export openers
          </Button>
          <Button disabled={pending} onClick={exportReport}>
            <Download className="mr-2 h-4 w-4" />
            Download CSV
          </Button>
        </div>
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

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Engagement funnel</h2>
        <div className="mt-4 space-y-3">
          <FunnelRow label="Sent / delivered" value={funnel.sent} max={funnelMax} />
          <FunnelRow label="People who opened" value={funnel.uniqueOpens} max={funnelMax} />
          <FunnelRow label="People who clicked" value={funnel.uniqueClicks} max={funnelMax} />
          <FunnelRow label="Not opened yet" value={funnel.notOpened} max={funnelMax} muted />
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Queued" value={formatNumber(c.queued)} />
        <Stat label="Sent" value={formatNumber(c.sent)} />
        <Stat label="Delivered" value={formatNumber(c.delivered)} />
        <Stat
          label="People who opened"
          value={formatNumber(c.uniqueOpens)}
          hint={`${formatNumber(c.opens)} total opens`}
        />
        <Stat
          label="People who clicked"
          value={formatNumber(c.uniqueClicks)}
          hint={`${formatNumber(c.clicks)} total clicks`}
        />
        <Stat label="Bounces (hard/soft)" value={`${formatNumber(c.hardBounces)} / ${formatNumber(c.softBounces)}`} />
        <Stat label="Unsubscribes" value={formatNumber(c.unsubscribes)} />
        <Stat label="Complaints" value={formatNumber(c.complaints)} />
        <Stat label="% who opened" value={formatPercent(c.openRate)} />
        <Stat label="% who clicked" value={formatPercent(c.clickRate)} />
        <Stat label="Bounce rate" value={formatPercent(c.bounceRate)} />
        <Stat label="Not opened yet" value={formatNumber(funnel.notOpened)} />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Devices</h2>
          <BreakdownList items={report.devices} empty="No device data yet." />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Email clients</h2>
          <BreakdownList items={report.clients} empty="No client data yet." />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Link analytics</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-2 py-2">URL</th>
                <th className="px-2 py-2">Total clicks</th>
                <th className="px-2 py-2">People who clicked</th>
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
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Who opened</h2>
            <p className="mt-1 text-xs text-slate-500">
              {formatNumber(report.openers.length)} recipients · search and export the list
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={openerQuery}
                onChange={(e) => setOpenerQuery(e.target.value)}
                placeholder="Search email…"
                className="h-9 w-56 pl-8"
              />
            </div>
            <Button variant="outline" size="sm" onClick={exportOpeners}>
              Export
            </Button>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-2 py-2">Email</th>
                <th className="px-2 py-2">First open</th>
                <th className="px-2 py-2">Time to open</th>
                <th className="px-2 py-2">Opens</th>
                <th className="px-2 py-2">Clicks</th>
              </tr>
            </thead>
            <tbody>
              {filteredOpeners.length === 0 ? (
                <tr>
                  <td className="px-2 py-4 text-slate-500" colSpan={5}>
                    {report.openers.length === 0
                      ? "No opens tracked yet. Opens appear after someone loads the email."
                      : "No matching openers."}
                  </td>
                </tr>
              ) : (
                filteredOpeners.map((row) => (
                  <tr key={row.id} className="border-b border-slate-50">
                    <td className="px-2 py-2 text-slate-800">
                      {row.contactId ? (
                        <Link href={`/contacts/${row.contactId}`} className="hover:underline">
                          {row.email}
                        </Link>
                      ) : (
                        row.email
                      )}
                    </td>
                    <td className="px-2 py-2 text-slate-600">
                      {row.openedAt ? formatDateTime(row.openedAt) : "—"}
                    </td>
                    <td className="px-2 py-2 text-slate-600">
                      {formatMinutes(row.minutesToOpen)}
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
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Who clicked</h2>
            <p className="mt-1 text-xs text-slate-500">
              {formatNumber(report.clickers.length)} recipients
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={clickerQuery}
                onChange={(e) => setClickerQuery(e.target.value)}
                placeholder="Search email…"
                className="h-9 w-56 pl-8"
              />
            </div>
            <Button variant="outline" size="sm" onClick={exportClickers}>
              Export
            </Button>
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-2 py-2">Email</th>
                <th className="px-2 py-2">First click</th>
                <th className="px-2 py-2">Time to click</th>
                <th className="px-2 py-2">Clicks</th>
              </tr>
            </thead>
            <tbody>
              {filteredClickers.length === 0 ? (
                <tr>
                  <td className="px-2 py-4 text-slate-500" colSpan={4}>
                    {report.clickers.length === 0 ? "No clicks tracked yet." : "No matching clickers."}
                  </td>
                </tr>
              ) : (
                filteredClickers.map((row) => (
                  <tr key={row.id} className="border-b border-slate-50">
                    <td className="px-2 py-2 text-slate-800">
                      {row.contactId ? (
                        <Link href={`/contacts/${row.contactId}`} className="hover:underline">
                          {row.email}
                        </Link>
                      ) : (
                        row.email
                      )}
                    </td>
                    <td className="px-2 py-2 text-slate-600">
                      {row.clickedAt ? formatDateTime(row.clickedAt) : "—"}
                    </td>
                    <td className="px-2 py-2 text-slate-600">
                      {formatMinutes(row.minutesToClick)}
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Recent tracking events</h2>
          <div className="flex gap-1">
            {(["all", "open", "click"] as const).map((key) => (
              <Button
                key={key}
                size="sm"
                variant={eventFilter === key ? "default" : "outline"}
                onClick={() => setEventFilter(key)}
              >
                {key === "all" ? "All" : key === "open" ? "Opens" : "Clicks"}
              </Button>
            ))}
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {filteredEvents.length === 0 ? (
            <p className="text-sm text-slate-500">No events recorded yet.</p>
          ) : (
            filteredEvents.map((event) => (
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
                    {event.client ? ` · ${event.client}` : ""}
                    {event.device && event.device !== "unknown" ? ` · ${event.device}` : ""}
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

function FunnelRow({
  label,
  value,
  max,
  muted,
}: {
  label: string;
  value: number;
  max: number;
  muted?: boolean;
}) {
  const pct = Math.min(100, Math.round((value / Math.max(max, 1)) * 100));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className={muted ? "text-slate-500" : "text-slate-800"}>{label}</span>
        <span className="font-medium text-slate-900">
          {formatNumber(value)} · {pct}%
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${muted ? "bg-slate-300" : "bg-emerald-500"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function BreakdownList({
  items,
  empty,
}: {
  items: Array<{ label: string; count: number }>;
  empty: string;
}) {
  if (items.length === 0) {
    return <p className="mt-3 text-sm text-slate-500">{empty}</p>;
  }
  const max = Math.max(...items.map((item) => item.count), 1);
  return (
    <div className="mt-3 space-y-2">
      {items.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="capitalize text-slate-700">{item.label}</span>
            <span className="text-slate-900">{formatNumber(item.count)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-slate-700"
              style={{ width: `${Math.round((item.count / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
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

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold text-slate-900">{value}</div>
      {hint ? <div className="mt-0.5 text-xs text-slate-400">{hint}</div> : null}
    </div>
  );
}

function formatMinutes(value: number | null) {
  if (value == null) return "—";
  if (value < 60) return `${value}m`;
  const hours = Math.floor(value / 60);
  const mins = value % 60;
  return mins ? `${hours}h ${mins}m` : `${hours}h`;
}

function toCsv(rows: string[][]) {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const value = cell ?? "";
          if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
          return value;
        })
        .join(","),
    )
    .join("\n");
}

function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
