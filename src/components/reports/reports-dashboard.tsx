"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  Download,
  Eye,
  MailCheck,
  Megaphone,
  MousePointerClick,
  TrendingUp,
  UserMinus,
  Users,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";

import { AnalyticsCharts } from "@/components/reports/analytics-charts";
import { StatCard } from "@/components/dashboard/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/utils/format";
import {
  exportAnalyticsCsvAction,
  getReportsBundleAction,
} from "@/server/actions/analytics";

type Bundle = {
  workspaceAnalytics: {
    range: { preset: string; from: string; to: string; label: string };
    cards: {
      totalAudience: number;
      audienceGrowth: number;
      audienceGrowthPct: number;
      campaignsSent: number;
      emailsDelivered: number;
      openRate: number;
      clickRate: number;
      bounceRate: number;
      unsubscribeRate: number;
    };
    totals: {
      queued: number;
      sent: number;
      delivered: number;
      hardBounces: number;
      softBounces: number;
      opens: number;
      uniqueOpens: number;
      clicks: number;
      uniqueClicks: number;
      unsubscribes: number;
      complaints: number;
      failed: number;
    };
    charts: {
      audienceGrowth: Array<{ label: string; contacts: number }>;
      dailySending: Array<{ label: string; sent: number; delivered: number; opens: number; clicks: number }>;
      engagement: Array<{ label: string; opens: number; clicks: number }>;
      campaignPerformance: Array<{
        id: string;
        name: string;
        sent: number;
        openRate: number;
        clickRate: number;
      }>;
      subscribersOverTime: Array<{ label: string; total: number }>;
    };
    privacyNote: string;
  };
  contacts: Array<{
    id: string;
    type: string;
    title: string;
    createdAt: string;
    contact: { email: string };
  }>;
  lists: Array<{ id: string; name: string; members: number; opens: number; clicks: number }>;
  segments: Array<{ id: string; name: string; updatedAt: string }>;
  automations: Array<{
    id: string;
    name: string;
    enrolledCount: number;
    emailsSent: number;
    openRate: number;
  }>;
};

const PRESETS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "custom", label: "Custom" },
] as const;

export function ReportsDashboard({ initial }: { initial: Bundle }) {
  const [bundle, setBundle] = useState(initial);
  const [preset, setPreset] = useState(initial.workspaceAnalytics.range.preset);
  const [from, setFrom] = useState(initial.workspaceAnalytics.range.from.slice(0, 10));
  const [to, setTo] = useState(initial.workspaceAnalytics.range.to.slice(0, 10));
  const [pending, startTransition] = useTransition();

  const cards = bundle.workspaceAnalytics.cards;
  const totals = bundle.workspaceAnalytics.totals;

  function refresh(nextPreset = preset) {
    startTransition(async () => {
      const result = await getReportsBundleAction({
        preset: nextPreset,
        from: nextPreset === "custom" ? from : undefined,
        to: nextPreset === "custom" ? to : undefined,
      });
      if (!result.ok) {
        toast.error(result.message ?? "Failed to load analytics");
        return;
      }
      setBundle(result.data as Bundle);
      setPreset(result.data.workspaceAnalytics.range.preset);
    });
  }

  function download(kind: "workspace" | "lists" | "automations" | "contacts") {
    startTransition(async () => {
      const result = await exportAnalyticsCsvAction({
        kind,
        preset,
        from: preset === "custom" ? from : undefined,
        to: preset === "custom" ? to : undefined,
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
      toast.success("Export downloaded");
    });
  }

  const rangeLabel = useMemo(() => bundle.workspaceAnalytics.range.label, [bundle]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">
            Delivery and engagement analytics · {rangeLabel}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={pending} onClick={() => download("workspace")}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3">
        {PRESETS.map((item) => (
          <Button
            key={item.key}
            size="sm"
            variant={preset === item.key ? "default" : "outline"}
            disabled={pending}
            onClick={() => {
              setPreset(item.key);
              if (item.key !== "custom") refresh(item.key);
            }}
          >
            {item.label}
          </Button>
        ))}
        {preset === "custom" ? (
          <>
            <Input type="date" className="h-9 w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" className="h-9 w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
            <Button size="sm" disabled={pending} onClick={() => refresh("custom")}>
              Apply
            </Button>
          </>
        ) : null}
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{bundle.workspaceAnalytics.privacyNote}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total audience" value={formatNumber(cards.totalAudience)} icon={Users} />
        <StatCard
          title="Audience growth"
          value={formatNumber(cards.audienceGrowth)}
          icon={TrendingUp}
          hint={`${formatPercent(cards.audienceGrowthPct)} vs start of range`}
        />
        <StatCard title="Campaigns sent" value={formatNumber(cards.campaignsSent)} icon={Megaphone} />
        <StatCard title="Emails delivered" value={formatNumber(cards.emailsDelivered)} icon={MailCheck} />
        <StatCard title="Open rate" value={formatPercent(cards.openRate)} icon={Eye} />
        <StatCard title="Click rate" value={formatPercent(cards.clickRate)} icon={MousePointerClick} />
        <StatCard title="Bounce rate" value={formatPercent(cards.bounceRate)} icon={AlertTriangle} />
        <StatCard title="Unsubscribe rate" value={formatPercent(cards.unsubscribeRate)} icon={UserMinus} />
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MiniStat label="Queued" value={totals.queued} />
        <MiniStat label="Sent" value={totals.sent} />
        <MiniStat label="Unique opens" value={totals.uniqueOpens} />
        <MiniStat label="Unique clicks" value={totals.uniqueClicks} />
        <MiniStat label="Hard / soft bounces" value={`${totals.hardBounces} / ${totals.softBounces}`} />
      </section>

      <AnalyticsCharts
        audienceGrowth={bundle.workspaceAnalytics.charts.audienceGrowth}
        dailySending={bundle.workspaceAnalytics.charts.dailySending}
        engagement={bundle.workspaceAnalytics.charts.engagement}
        campaignPerformance={bundle.workspaceAnalytics.charts.campaignPerformance}
        subscribersOverTime={bundle.workspaceAnalytics.charts.subscribersOverTime}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <ReportTable
          title="Campaign report"
          actionLabel="Export campaigns summary"
          onExport={() => download("workspace")}
          headers={["Campaign", "Sent", "Open %", "Click %"]}
          rows={bundle.workspaceAnalytics.charts.campaignPerformance.map((campaign) => [
            <Link
              key={campaign.id}
              href={`/campaigns/${campaign.id}/report`}
              className="font-medium text-emerald-700 hover:underline"
            >
              {campaign.name}
            </Link>,
            formatNumber(campaign.sent ?? 0),
            formatPercent(campaign.openRate),
            formatPercent(campaign.clickRate),
          ])}
        />

        <ReportTable
          title="List performance"
          actionLabel="Export lists"
          onExport={() => download("lists")}
          headers={["List", "Members", "Opens", "Clicks"]}
          rows={bundle.lists.map((list) => [
            list.name,
            formatNumber(list.members),
            formatNumber(list.opens),
            formatNumber(list.clicks),
          ])}
        />

        <ReportTable
          title="Automation performance"
          actionLabel="Export automations"
          onExport={() => download("automations")}
          headers={["Automation", "Enrolled", "Emails", "Open %"]}
          rows={bundle.automations.map((item) => [
            item.name,
            formatNumber(item.enrolledCount),
            formatNumber(item.emailsSent),
            formatPercent(item.openRate),
          ])}
        />

        <ReportTable
          title="Segment performance"
          headers={["Segment", "Updated"]}
          rows={bundle.segments.map((segment) => [
            segment.name,
            formatDateTime(segment.updatedAt),
          ])}
        />
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Contact activity</h2>
          <Button variant="outline" size="sm" disabled={pending} onClick={() => download("contacts")}>
            Export activity
          </Button>
        </div>
        <div className="space-y-2">
          {bundle.contacts.length === 0 ? (
            <p className="text-sm text-slate-500">No contact engagement events in this range.</p>
          ) : (
            bundle.contacts.slice(0, 40).map((event) => (
              <div
                key={event.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">{event.title}</div>
                  <div className="text-xs text-slate-500">
                    {event.contact.email} · {formatDateTime(event.createdAt)}
                  </div>
                </div>
                <Badge variant="outline">{event.type}</Badge>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold text-slate-900">
        {typeof value === "number" ? formatNumber(value) : value}
      </div>
    </div>
  );
}

function ReportTable(props: {
  title: string;
  headers: string[];
  rows: Array<Array<React.ReactNode>>;
  actionLabel?: string;
  onExport?: () => void;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">{props.title}</h2>
        {props.onExport ? (
          <Button variant="ghost" size="sm" onClick={props.onExport}>
            {props.actionLabel || "Export"}
          </Button>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
              {props.headers.map((header) => (
                <th key={header} className="px-2 py-2 font-medium">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.rows.length === 0 ? (
              <tr>
                <td className="px-2 py-4 text-slate-500" colSpan={props.headers.length}>
                  No data
                </td>
              </tr>
            ) : (
              props.rows.map((row, index) => (
                <tr key={index} className="border-b border-slate-50 last:border-0">
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="px-2 py-2 text-slate-700">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
