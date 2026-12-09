import { Suspense } from "react";
import { requireWorkspacePermission } from "@/lib/auth/session";
import { hasWorkspacePermission } from "@/lib/auth/workspace-rbac";
import { BrandsManager } from "@/components/settings/brands-manager";
import { ensureDefaultBrandFromSettings, listBrands } from "@/server/services/brands";

export const instant = false;

async function BrandsContent() {
  const workspace = await requireWorkspacePermission("settings:read");
  const canWrite = hasWorkspacePermission(workspace.membership.role, "settings:write");
  await ensureDefaultBrandFromSettings(workspace.organizationId);
  const brands = await listBrands(workspace.organizationId);

  return (
    <BrandsManager
      canWrite={canWrite}
      initialBrands={brands.map((brand) => ({
        id: brand.id,
        name: brand.name,
        fromName: brand.fromName,
        fromEmail: brand.fromEmail,
        replyToEmail: brand.replyToEmail,
        companyName: brand.companyName,
        mailingAddress: brand.mailingAddress,
        isDefault: brand.isDefault,
      }))}
    />
  );
}

export default async function BrandsSettingsPage() {
  await requireWorkspacePermission("settings:read");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Brands</h1>
        <p className="mt-1 text-sm text-slate-500">
          Workspace sender profiles for campaigns. Email delivery still uses providers configured in
          Settings.
        </p>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <a className="text-emerald-700 hover:underline" href="/settings">
            Settings
          </a>
          <a className="text-emerald-700 hover:underline" href="/settings/team">
            Team
          </a>
        </div>
      </div>
      <Suspense
        fallback={<div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />}
      >
        <BrandsContent />
      </Suspense>
    </div>
  );
}