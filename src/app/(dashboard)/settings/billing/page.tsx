import { requireWorkspace } from "@/lib/auth/session";
import { hasWorkspacePermission } from "@/lib/auth/workspace-rbac";
import { getBillingOverview } from "@/server/services/billing";
import { getUsageSnapshot } from "@/server/services/usage";
import { BillingPanel } from "@/components/settings/billing-panel";
import { AdminAccessCard } from "@/components/settings/admin-access-card";

export const instant = false;

export default async function BillingSettingsPage() {
  const workspace = await requireWorkspace();
  const canManage = hasWorkspacePermission(workspace.membership.role, "billing:manage");

  if (!canManage) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Billing</h1>
          <p className="mt-1 text-sm text-slate-500">
            Subscriptions, usage meters, invoices, and Stripe checkout.
          </p>
        </div>
        <AdminAccessCard />
      </div>
    );
  }

  const [overview, usage] = await Promise.all([
    getBillingOverview(workspace.organizationId),
    getUsageSnapshot(workspace.organizationId),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Billing</h1>
        <p className="mt-1 text-sm text-slate-500">
          Subscriptions, usage meters, invoices, and Stripe checkout.
        </p>
      </div>
      <BillingPanel
        canManage={canManage}
        stripeConfigured={overview.stripeConfigured}
        billing={{
          plan: overview.billing.plan,
          status: overview.billing.status,
          billingInterval: overview.billing.billingInterval,
          paymentStatus: overview.billing.paymentStatus,
          cancelAtPeriodEnd: overview.billing.cancelAtPeriodEnd,
          trialEndsAt: overview.billing.trialEndsAt?.toISOString() ?? null,
          currentPeriodEnd: overview.billing.currentPeriodEnd?.toISOString() ?? null,
          lastPaymentError: overview.billing.lastPaymentError,
          contactLimit: overview.billing.contactLimit,
          emailLimit: overview.billing.emailLimit,
          teamMemberLimit: overview.billing.teamMemberLimit,
          automationLimit: overview.billing.automationLimit,
          campaignLimit: overview.billing.campaignLimit,
          emailsSentMonth: overview.billing.emailsSentMonth,
          stripeSubscriptionId: overview.billing.stripeSubscriptionId,
        }}
        plans={overview.plans.map((plan) => ({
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
        }))}
        invoices={overview.invoices.map((invoice) => ({
          id: invoice.id,
          number: invoice.number,
          amountCents: invoice.amountCents,
          currency: invoice.currency,
          status: invoice.status,
          hostedInvoiceUrl: invoice.hostedInvoiceUrl,
          pdfUrl: invoice.pdfUrl,
          createdAt: invoice.createdAt.toISOString(),
        }))}
        usage={usage}
      />
    </div>
  );
}
