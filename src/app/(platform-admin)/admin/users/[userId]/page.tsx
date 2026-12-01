import { notFound } from "next/navigation";
import {
  hasPlatformPermission,
  requirePlatformPermission,
} from "@/lib/auth/platform-admin";
import { getPlatformUserDetail } from "@/server/services/admin-users";
import { UserDetailPanel } from "@/components/admin/user-detail-panel";
import { NotFoundError } from "@/lib/errors";

export const instant = false;

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const admin = await requirePlatformPermission("users:read");
  const { userId } = await params;

  let detail;
  try {
    detail = await getPlatformUserDetail(userId);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <UserDetailPanel
      canWrite={hasPlatformPermission(admin.platformRole, "users:write")}
      canRoles={hasPlatformPermission(admin.platformRole, "users:roles")}
      user={{
        id: detail.user.id,
        name: detail.user.name,
        email: detail.user.email,
        platformRole: detail.user.platformRole,
        suspendedAt: detail.user.suspendedAt?.toISOString() ?? null,
        suspendedReason: detail.user.suspendedReason,
        emailVerified: detail.user.emailVerified,
        createdAt: detail.user.createdAt.toISOString(),
      }}
      memberships={detail.user.members.map((membership) => ({
        id: membership.id,
        role: membership.role,
        organizationId: membership.organizationId,
        organization: {
          id: membership.organization.id,
          name: membership.organization.name,
          slug: membership.organization.slug,
          status: membership.organization.status,
          billing: membership.organization.billing
            ? {
                plan: membership.organization.billing.plan,
                status: membership.organization.billing.status,
              }
            : null,
          _count: membership.organization._count,
        },
      }))}
      usageByOrg={detail.usageByOrg}
    />
  );
}
