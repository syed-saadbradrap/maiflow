import { requireWorkspace } from "@/lib/auth/session";
import { hasWorkspacePermission } from "@/lib/auth/workspace-rbac";
import { listIntegrations } from "@/server/services/integrations";
import { IntegrationsPanel } from "@/components/integrations/integrations-panel";

export const instant = false;

export default async function IntegrationsPage() {
  const workspace = await requireWorkspace();
  const canManage = hasWorkspacePermission(workspace.membership.role, "integrations:manage");
  const integrations = await listIntegrations(workspace.organizationId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Integrations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Shopify, WooCommerce, WordPress, Zapier, and Google Sheets. OAuth connects when provider
          credentials are configured.
        </p>
      </div>
      <IntegrationsPanel
        canManage={canManage}
        initial={integrations.map((item) => ({
          catalog: item.catalog,
          configured: item.configured,
          missingEnv: item.missingEnv,
          record: item.record
            ? {
                id: item.record.id,
                status: item.record.status,
                externalAccountLabel: item.record.externalAccountLabel,
                lastError: item.record.lastError,
                connectedAt: item.record.connectedAt?.toISOString() ?? null,
                config: item.record.config,
              }
            : null,
        }))}
      />
    </div>
  );
}
