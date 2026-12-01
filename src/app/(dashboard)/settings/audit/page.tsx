import { requireWorkspacePermission } from "@/lib/auth/session";
import { AuditLogPanel } from "@/components/settings/audit-log-panel";
import { listWorkspaceAuditLogs } from "@/server/services/workspace-audit";

export const instant = false;

export default async function WorkspaceAuditPage() {
  const workspace = await requireWorkspacePermission("audit:read");
  const data = await listWorkspaceAuditLogs({
    organizationId: workspace.organizationId,
    page: 1,
    pageSize: 25,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Audit log</h1>
        <p className="mt-1 text-sm text-slate-500">
          Security and configuration events for this workspace. Distinct from the dashboard activity feed.
        </p>
      </div>
      <AuditLogPanel
        initialPage={data.page}
        initialPageSize={data.pageSize}
        initialTotal={data.total}
        initialRows={data.rows.map((row) => ({
          id: row.id,
          action: row.action,
          resourceType: row.resourceType,
          resourceId: row.resourceId,
          metadata: row.metadata,
          ipAddress: row.ipAddress,
          createdAt: row.createdAt.toISOString(),
          user: row.user,
        }))}
      />
    </div>
  );
}
