import {
  hasPlatformPermission,
  requirePlatformPermission,
} from "@/lib/auth/platform-admin";
import { listPlans } from "@/server/services/plans";
import { AdminPlansPanel } from "@/components/admin/plans-admin-panel";

export const instant = false;

export default async function AdminPlansPage() {
  const admin = await requirePlatformPermission("plans:read");
  const plans = await listPlans({ includeInactive: true });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Plan management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Create and edit pricing, limits, features, and plan availability.
        </p>
      </div>
      <AdminPlansPanel
        canWrite={hasPlatformPermission(admin.platformRole, "plans:write")}
        initialPlans={plans.map((plan) => ({
          id: plan.id,
          key: plan.key,
          name: plan.name,
          description: plan.description,
          monthlyPriceCents: plan.monthlyPriceCents,
          yearlyPriceCents: plan.yearlyPriceCents,
          contactLimit: plan.contactLimit,
          emailLimit: plan.emailLimit,
          teamMemberLimit: plan.teamMemberLimit,
          automationLimit: plan.automationLimit,
          campaignLimit: plan.campaignLimit,
          features: plan.features,
          stripePriceIdMonthly: plan.stripePriceIdMonthly,
          stripePriceIdYearly: plan.stripePriceIdYearly,
          isActive: plan.isActive,
          isPublic: plan.isPublic,
          sortOrder: plan.sortOrder,
        }))}
      />
    </div>
  );
}
