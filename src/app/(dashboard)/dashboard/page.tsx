import { Suspense } from "react";
import {
  MousePointerClick,
  MailCheck,
  Megaphone,
  Send,
  Users,
  Eye,
} from "lucide-react";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { AudienceGrowthChartLazy } from "@/components/dashboard/audience-growth-chart-lazy";
import { GettingStartedChecklist } from "@/components/dashboard/getting-started";
import { RecentCampaigns } from "@/components/dashboard/recent-campaigns";
import { StatCard } from "@/components/dashboard/stat-card";
import { requireWorkspace } from "@/lib/auth/session";
import { getDashboardMetrics } from "@/server/services/dashboard";
import { formatNumber, formatPercent } from "@/lib/utils/format";

function DashboardMetricsSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <div className="h-8 w-40 animate-pulse rounded bg-slate-100" />
        <div className="mt-2 h-4 w-72 animate-pulse rounded bg-slate-100" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white xl:col-span-2" />
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

async function DashboardMetrics() {
  const workspace = await requireWorkspace();
  const metrics = await getDashboardMetrics(workspace.organizationId);
  const isDemoData = process.env.NODE_ENV === "development";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">
          Workspace overview for{" "}
          <span className="font-medium text-slate-700">{workspace.organization.name}</span>
          {isDemoData ? " · metrics reflect seeded development data when present" : null}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        <StatCard title="Total audience" value={formatNumber(metrics.totals.contacts)} icon={Users} />
        <StatCard title="Campaigns sent" value={formatNumber(metrics.totals.campaigns)} icon={Megaphone} />
        <StatCard title="Emails sent" value={formatNumber(metrics.totals.emailsSent)} icon={Send} />
        <StatCard title="Emails delivered" value={formatNumber(metrics.totals.emailsDelivered)} icon={MailCheck} />
        <StatCard title="Open rate" value={formatPercent(metrics.totals.openRate)} icon={Eye} hint="Includes privacy-proxy opens" />
        <StatCard
          title="Click rate"
          value={formatPercent(metrics.totals.clickRate)}
          icon={MousePointerClick}
        />
        <StatCard title="Bounce rate" value={formatPercent(metrics.totals.bounceRate)} icon={MailCheck} />
        <StatCard title="Unsubscribe rate" value={formatPercent(metrics.totals.unsubscribeRate)} icon={Users} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <AudienceGrowthChartLazy data={metrics.growth} isDemo={isDemoData} />
        </div>
        <GettingStartedChecklist items={metrics.checklist} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <RecentCampaigns campaigns={metrics.recentCampaigns} />
        </div>
        <ActivityFeed items={metrics.activities} />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardMetricsSkeleton />}>
      <DashboardMetrics />
    </Suspense>
  );
}
