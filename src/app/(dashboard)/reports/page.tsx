import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { resolveAnalyticsRange } from "@/lib/analytics/range";
import {
  getAutomationPerformanceReport,
  getContactEngagementReport,
  getListPerformanceReport,
  getSegmentPerformanceReport,
  getWorkspaceAnalytics,
} from "@/server/services/analytics";
import { ReportsDashboard } from "@/components/reports/reports-dashboard";

export const instant = false;

async function ReportsContent() {
  const workspace = await requireWorkspace();
  const range = resolveAnalyticsRange({ preset: "30d" });
  const [workspaceAnalytics, contacts, lists, segments, automations] = await Promise.all([
    getWorkspaceAnalytics(workspace.organizationId, { preset: "30d" }),
    getContactEngagementReport(workspace.organizationId, range),
    getListPerformanceReport(workspace.organizationId),
    getSegmentPerformanceReport(workspace.organizationId),
    getAutomationPerformanceReport(workspace.organizationId),
  ]);

  return (
    <ReportsDashboard
      initial={{
        workspaceAnalytics: {
          ...workspaceAnalytics,
          range: {
            ...workspaceAnalytics.range,
            from: workspaceAnalytics.range.from.toISOString(),
            to: workspaceAnalytics.range.to.toISOString(),
          },
        },
        contacts: contacts.map((item) => ({
          ...item,
          createdAt: item.createdAt.toISOString(),
        })),
        lists,
        segments: segments.map((item) => ({
          ...item,
          updatedAt: item.updatedAt.toISOString(),
        })),
        automations,
      }}
    />
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <ReportsContent />
    </Suspense>
  );
}
