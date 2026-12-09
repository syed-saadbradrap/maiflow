"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  cancelSubscriptionAction,
  changePlanAction,
  createCheckoutAction,
  openBillingPortalAction,
  renewSubscriptionAction,
  startTrialAction,
} from "@/server/actions/billing";

type PlanRow = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  contactLimit: number;
  emailLimit: number;
  teamMemberLimit: number;
  automationLimit: number;
  campaignLimit: number;
  features: unknown;
};

type BillingRow = {
  plan: string;
  status: string;
  billingInterval: string;
  paymentStatus: string;
  cancelAtPeriodEnd: boolean;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  lastPaymentError: string | null;
  contactLimit: number;
  emailLimit: number;
  teamMemberLimit: number;
  automationLimit: number;
  campaignLimit: number;
  emailsSentMonth: number;
  stripeSubscriptionId: string | null;
};

type InvoiceRow = {
  id: string;
  number: string | null;
  amountCents: number;
  currency: string;
  status: string;
  hostedInvoiceUrl: string | null;
  pdfUrl: string | null;
  createdAt: string;
};

type UsageRow = {
  contacts: number;
  emailsSent: number;
  campaignsCreated: number;
  automationsActive: number;
  teamMembers: number;
  limits: {
    contactLimit: number;
    emailLimit: number;
    campaignLimit: number;
    automationLimit: number;
    teamMemberLimit: number;
  };
  warnings: Array<{ metric: string; used: number; limit: number; ratio: number }>;
  overLimit: Array<{ metric: string; used: number; limit: number }>;
};

function money(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const ratio = limit <= 0 ? 0 : Math.min(1, used / limit);
  const over = used >= limit && limit > 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-sm">
        <span className="text-slate-600">{label}</span>
        <span className={over ? "font-medium text-red-600" : "text-slate-900"}>
          {used.toLocaleString()} / {limit.toLocaleString()}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${over ? "bg-red-500" : ratio >= 0.8 ? "bg-amber-500" : "bg-emerald-500"}`}
          style={{ width: `${ratio === 0 ? 0 : Math.max(4, ratio * 100)}%` }}
        />
      </div>
    </div>
  );
}

export function BillingPanel({
  billing,
  plans,
  invoices,
  usage,
  stripeConfigured,
  canManage,
}: {
  billing: BillingRow;
  plans: PlanRow[];
  invoices: InvoiceRow[];
  usage: UsageRow;
  stripeConfigured: boolean;
  canManage: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [interval, setInterval] = useState<"monthly" | "yearly">(
    billing.billingInterval === "yearly" ? "yearly" : "monthly",
  );
  const [selectedPlan, setSelectedPlan] = useState(billing.plan === "free" ? "starter" : billing.plan);

  const selected = useMemo(
    () => plans.find((plan) => plan.key === selectedPlan) ?? null,
    [plans, selectedPlan],
  );

  function runCheckout() {
    startTransition(async () => {
      const result = await createCheckoutAction({ planKey: selectedPlan, interval });
      if (!result.ok) {
        toast.error(result.message ?? "Checkout unavailable");
        return;
      }
      window.location.href = result.url;
    });
  }

  function runChangePlan() {
    startTransition(async () => {
      const result = await changePlanAction({ planKey: selectedPlan, interval });
      if (!result.ok) {
        toast.error(result.message ?? "Could not change plan");
        return;
      }
      if (result.result.mode === "checkout") {
        window.location.href = result.result.url;
        return;
      }
      toast.success("Plan updated");
    });
  }

  return (
    <div className="space-y-8">
      {!stripeConfigured ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Stripe is not configured. Paid checkout and the customer portal require{" "}
          <code className="rounded bg-white px-1">STRIPE_SECRET_KEY</code>,{" "}
          <code className="rounded bg-white px-1">STRIPE_WEBHOOK_SECRET</code>, and plan price IDs.
          Free plan and local trial/usage enforcement still work.
        </div>
      ) : null}

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Current subscription</h2>
            <p className="mt-1 text-sm text-slate-500">
              Plan <span className="font-medium text-slate-800">{billing.plan}</span> · status{" "}
              <span className="font-medium text-slate-800">{billing.status}</span> · payment{" "}
              <span className="font-medium text-slate-800">{billing.paymentStatus}</span>
            </p>
            {billing.cancelAtPeriodEnd ? (
              <p className="mt-2 text-sm text-amber-700">Cancellation scheduled at period end.</p>
            ) : null}
            {billing.lastPaymentError ? (
              <p className="mt-2 text-sm text-red-600">{billing.lastPaymentError}</p>
            ) : null}
          </div>
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await openBillingPortalAction();
                    if (!result.ok) {
                      toast.error(result.message ?? "Portal unavailable");
                      return;
                    }
                    window.location.href = result.url;
                  })
                }
              >
                Customer portal
              </Button>
              {billing.cancelAtPeriodEnd || billing.status === "canceled" ? (
                <Button
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await renewSubscriptionAction();
                      if (!result.ok) toast.error(result.message ?? "Could not renew");
                      else toast.success("Subscription renewed");
                    })
                  }
                >
                  Renew
                </Button>
              ) : (
                <Button
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await cancelSubscriptionAction(false);
                      if (!result.ok) toast.error(result.message ?? "Could not cancel");
                      else toast.success("Cancellation scheduled");
                    })
                  }
                >
                  Cancel
                </Button>
              )}
            </div>
          ) : null}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">Usage</h2>
        <p className="mt-1 text-sm text-slate-500">
          Meters reset monthly. Warnings appear at 80% and actions are blocked over limit.
        </p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Meter label="Contacts" used={usage.contacts} limit={usage.limits.contactLimit} />
          <Meter label="Emails this month" used={usage.emailsSent} limit={usage.limits.emailLimit} />
          <Meter
            label="Campaigns this month"
            used={usage.campaignsCreated}
            limit={usage.limits.campaignLimit}
          />
          <Meter
            label="Active automations"
            used={usage.automationsActive}
            limit={usage.limits.automationLimit}
          />
          <Meter label="Team members" used={usage.teamMembers} limit={usage.limits.teamMemberLimit} />
        </div>
        {usage.warnings.length || usage.overLimit.length ? (
          <div className="mt-4 space-y-1 text-sm">
            {usage.overLimit.map((row) => (
              <p key={row.metric} className="text-red-600">
                Over limit: {row.metric} ({row.used}/{row.limit})
              </p>
            ))}
            {usage.warnings.map((row) => (
              <p key={row.metric} className="text-amber-700">
                Approaching limit: {row.metric} ({Math.round(row.ratio * 100)}%)
              </p>
            ))}
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">Change plan</h2>
        {!canManage ? (
          <p className="mt-2 text-sm text-slate-500">
            Only workspace owners and admins can change billing plans.
          </p>
        ) : null}
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <Label>Plan</Label>
            <Select value={selectedPlan} onValueChange={setSelectedPlan} disabled={!canManage}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {plans.map((plan) => (
                  <SelectItem key={plan.id} value={plan.key}>
                    {plan.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Billing interval</Label>
            <Select
              value={interval}
              onValueChange={(value) => setInterval(value as "monthly" | "yearly")}
              disabled={!canManage}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="yearly">Yearly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {canManage ? (
            <div className="flex items-end gap-2">
              {selectedPlan === "free" || billing.stripeSubscriptionId ? (
                <Button disabled={pending} onClick={runChangePlan}>
                  Apply change
                </Button>
              ) : (
                <Button disabled={pending} onClick={runCheckout}>
                  Checkout with Stripe
                </Button>
              )}
              {selectedPlan !== "free" ? (
                <Button
                  variant="outline"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await startTrialAction({ planKey: selectedPlan });
                      if (!result.ok) toast.error(result.message ?? "Could not start trial");
                      else toast.success("Trial started");
                    })
                  }
                >
                  Start trial
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        {selected ? (
          <p className="mt-4 text-sm text-slate-600">
            {selected.description} · {money(selected.monthlyPriceCents)}/mo ·{" "}
            {money(selected.yearlyPriceCents)}/yr · {selected.contactLimit.toLocaleString()} contacts ·{" "}
            {selected.emailLimit.toLocaleString()} emails
          </p>
        ) : null}
        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              disabled={!canManage}
              onClick={() => setSelectedPlan(plan.key)}
              className={`rounded-xl border p-4 text-left transition ${
                selectedPlan === plan.key
                  ? "border-emerald-500 bg-emerald-50"
                  : "border-slate-200 bg-slate-50 hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">{plan.name}</h3>
                <span className="text-sm text-slate-600">{money(plan.monthlyPriceCents)}</span>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {plan.contactLimit.toLocaleString()} contacts · {plan.emailLimit.toLocaleString()} emails ·{" "}
                {plan.teamMemberLimit} seats
              </p>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-slate-900">Invoices</h2>
        {invoices.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No invoices yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Number</th>
                  <th className="py-2 pr-4 font-medium">Amount</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Date</th>
                  <th className="py-2 font-medium">Links</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-b border-slate-100">
                    <td className="py-2 pr-4">{invoice.number ?? invoice.id.slice(0, 8)}</td>
                    <td className="py-2 pr-4">{money(invoice.amountCents)}</td>
                    <td className="py-2 pr-4">{invoice.status}</td>
                    <td className="py-2 pr-4">{new Date(invoice.createdAt).toLocaleDateString()}</td>
                    <td className="py-2">
                      <div className="flex gap-3">
                        {invoice.hostedInvoiceUrl ? (
                          <a className="text-emerald-700 hover:underline" href={invoice.hostedInvoiceUrl}>
                            View
                          </a>
                        ) : null}
                        {invoice.pdfUrl ? (
                          <a className="text-emerald-700 hover:underline" href={invoice.pdfUrl}>
                            PDF
                          </a>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
