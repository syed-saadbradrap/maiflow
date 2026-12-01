import {
  hasPlatformPermission,
  requirePlatformPermission,
} from "@/lib/auth/platform-admin";
import { searchOrganizations } from "@/server/services/admin-organizations";
import { AdminOrganizationsTable } from "@/components/admin/organizations-table";

export const instant = false;

export default async function AdminOrganizationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; status?: string }>;
}) {
  const admin = await requirePlatformPermission("organizations:read");
  const params = await searchParams;
  const result = await searchOrganizations({
    q: params.q,
    page: params.page ? Number(params.page) : 1,
    status: params.status,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Organizations</h1>
        <p className="mt-1 text-sm text-slate-500">
          Tenant list with subscription, usage counts, and suspension controls.
        </p>
      </div>
      <AdminOrganizationsTable
        canWrite={hasPlatformPermission(admin.platformRole, "organizations:write")}
        initialTotal={result.total}
        initialItems={result.items.map((org) => ({
          id: org.id,
          name: org.name,
          slug: org.slug,
          status: org.status,
          createdAt: org.createdAt.toISOString(),
          billing: org.billing
            ? { plan: org.billing.plan, status: org.billing.status }
            : null,
          _count: org._count,
        }))}
      />
    </div>
  );
}
