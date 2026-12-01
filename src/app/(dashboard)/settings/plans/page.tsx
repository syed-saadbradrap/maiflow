import { requireRole } from "@/lib/auth/session";
import { listPlans } from "@/server/services/plans";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const instant = false;

export default async function PlansPage() {
  await requireRole(["owner", "admin"]);
  const plans = await listPlans({ includeInactive: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Plans</h1>
        <p className="mt-1 text-sm text-slate-500">
          View available MailFlow plans. Platform administrators manage prices and limits in the
          admin panel. Change your workspace subscription from Billing.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => (
          <Card key={plan.id}>
            <CardHeader>
              <CardTitle>{plan.name}</CardTitle>
              <CardDescription>{plan.description}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-slate-600">
              <p>
                ${(plan.monthlyPriceCents / 100).toFixed(0)}/mo · $
                {(plan.yearlyPriceCents / 100).toFixed(0)}/yr
              </p>
              <p>Contacts: {plan.contactLimit.toLocaleString()}</p>
              <p>Emails/mo: {plan.emailLimit.toLocaleString()}</p>
              <p>Team members: {plan.teamMemberLimit}</p>
              <p>Automations: {plan.automationLimit}</p>
              <p>Campaigns: {plan.campaignLimit}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
