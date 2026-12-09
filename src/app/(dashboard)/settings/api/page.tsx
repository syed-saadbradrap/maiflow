import { requireRole } from "@/lib/auth/session";
import { ForbiddenError } from "@/lib/errors";
import { listApiKeys } from "@/server/services/api-keys";
import { ApiKeysPanel } from "@/components/settings/api-keys-panel";
import { AdminAccessCard } from "@/components/settings/admin-access-card";

export const instant = false;

export default async function ApiKeysPage() {
  try {
    const workspace = await requireRole(["owner", "admin"]);
    const keys = await listApiKeys(workspace.organizationId);

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">API keys</h1>
          <p className="mt-1 text-sm text-slate-500">
            Authenticate against <code>/api/v1/*</code> with Bearer or{" "}
            <code>X-Api-Key</code>. See <code>docs/API.md</code>.
          </p>
        </div>
        <ApiKeysPanel
          initialKeys={keys.map((key) => ({
            id: key.id,
            name: key.name,
            keyPrefix: key.keyPrefix,
            permissions: key.permissions,
            lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
            expiresAt: key.expiresAt?.toISOString() ?? null,
            revokedAt: key.revokedAt?.toISOString() ?? null,
            createdAt: key.createdAt.toISOString(),
          }))}
        />
      </div>
    );
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">API keys</h1>
            <p className="mt-1 text-sm text-slate-500">
              Authenticate against <code>/api/v1/*</code> with Bearer or <code>X-Api-Key</code>.
            </p>
          </div>
          <AdminAccessCard />
        </div>
      );
    }
    throw error;
  }
}