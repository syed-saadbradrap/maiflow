import { Suspense } from "react";
import Link from "next/link";
import {
  Users,
  CheckCircle2,
  XCircle,
  ShieldOff,
  List,
  Tag as TagIcon,
  PieChart,
  ArrowRight,
} from "lucide-react";
import { requireWorkspace } from "@/lib/auth/session";
import { getAudienceOverview } from "@/server/services/contacts";
import { StatCard } from "@/components/dashboard/stat-card";
import { StatusBadge } from "@/components/audience/status-badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatNumber } from "@/lib/utils/format";

export const instant = false;

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
    </div>
  );
}

async function AudienceOverviewContent() {
  const workspace = await requireWorkspace();
  const overview = await getAudienceOverview(workspace.organizationId);
  const { totals, recent } = overview;

  const contactStats = [
    { label: "Total contacts", value: formatNumber(totals.total), icon: Users },
    { label: "Subscribed", value: formatNumber(totals.subscribed), icon: CheckCircle2 },
    { label: "Unsubscribed", value: formatNumber(totals.unsubscribed), icon: XCircle },
    { label: "Suppressed / bounced", value: formatNumber(totals.suppressed + totals.bounced), icon: ShieldOff },
  ];

  const orgStats = [
    { label: "Lists", value: formatNumber(totals.lists), icon: List },
    { label: "Tags", value: formatNumber(totals.tags), icon: TagIcon },
    { label: "Segments", value: formatNumber(totals.segments), icon: PieChart },
    {
      label: "Delivery health",
      value: totals.total > 0 ? `${Math.round((totals.subscribed / totals.total) * 100)}%` : "—",
      icon: CheckCircle2,
    },
  ];

  const quickLinks = [
    { label: "View all contacts", href: "/contacts", icon: Users },
    { label: "Manage lists", href: "/lists", icon: List },
    { label: "Manage tags", href: "/tags", icon: TagIcon },
    { label: "Manage segments", href: "/segments", icon: PieChart },
    { label: "Import contacts", href: "/contacts/import", icon: ArrowRight },
  ];

  return (
    <div className="space-y-8">
      {/* Contact stats */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Contacts</h2>
          <Button variant="ghost" size="sm" asChild className="text-emerald-700">
            <Link href="/contacts">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {contactStats.map((item) => (
            <StatCard key={item.label} title={item.label} value={item.value} icon={item.icon} />
          ))}
        </div>
      </div>

      {/* Org stats */}
      <div>
        <div className="mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Organization</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {orgStats.map((item) => (
            <StatCard key={item.label} title={item.label} value={item.value} icon={item.icon} />
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent contacts */}
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Recently added</h2>
            <Button variant="ghost" size="sm" asChild className="text-emerald-700 text-xs">
              <Link href="/contacts">
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            </Button>
          </div>
          {recent.length === 0 ? (
            <p className="text-sm text-slate-400">No contacts yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-2.5">
                  <Link
                    href={`/contacts/${c.id}`}
                    className="text-sm font-medium text-slate-900 hover:text-emerald-700 hover:underline underline-offset-2 truncate"
                  >
                    {[c.firstName, c.lastName].filter(Boolean).join(" ") || c.email}
                  </Link>
                  <div className="flex items-center gap-3 flex-shrink-0 ml-3">
                    <StatusBadge value={c.status} />
                    <span className="text-xs text-slate-400">{formatDate(c.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Quick links */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">Quick links</h2>
          <ul className="space-y-1">
            {quickLinks.map(({ label, href, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-emerald-700 transition-colors"
                >
                  <Icon className="h-4 w-4 text-slate-400" />
                  {label}
                  <ArrowRight className="ml-auto h-3.5 w-3.5 text-slate-400" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default function AudiencePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Audience</h1>
        <p className="mt-1 text-sm text-slate-500">
          High-level overview of your audience health and engagement.
        </p>
      </div>
      <Suspense fallback={<OverviewSkeleton />}>
        <AudienceOverviewContent />
      </Suspense>
    </div>
  );
}
