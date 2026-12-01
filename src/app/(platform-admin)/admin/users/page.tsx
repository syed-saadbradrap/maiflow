import { requirePlatformPermission, hasPlatformPermission } from "@/lib/auth/platform-admin";
import { searchPlatformUsers } from "@/server/services/admin-users";
import { AdminUsersTable } from "@/components/admin/users-table";

export const instant = false;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const admin = await requirePlatformPermission("users:read");
  const params = await searchParams;
  const result = await searchPlatformUsers({
    q: params.q,
    page: params.page ? Number(params.page) : 1,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Users</h1>
        <p className="mt-1 text-sm text-slate-500">Search, inspect, suspend, and manage platform roles.</p>
      </div>
      <AdminUsersTable
        canWrite={hasPlatformPermission(admin.platformRole, "users:write")}
        initialTotal={result.total}
        initialItems={result.items.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          emailVerified: user.emailVerified,
          platformRole: user.platformRole,
          suspendedAt: user.suspendedAt?.toISOString() ?? null,
          createdAt: user.createdAt.toISOString(),
          _count: user._count,
        }))}
      />
    </div>
  );
}
