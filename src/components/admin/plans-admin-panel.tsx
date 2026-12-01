"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createAdminPlanAction, updateAdminPlanAction } from "@/server/actions/admin";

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
  stripePriceIdMonthly: string | null;
  stripePriceIdYearly: string | null;
  isActive: boolean;
  isPublic: boolean;
  sortOrder: number;
};

export function AdminPlansPanel({
  initialPlans,
  canWrite,
}: {
  initialPlans: PlanRow[];
  canWrite: boolean;
}) {
  const [plans, setPlans] = useState(initialPlans);
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState({
    key: "",
    name: "",
    monthlyPriceCents: 0,
    yearlyPriceCents: 0,
    contactLimit: 1000,
    emailLimit: 5000,
    teamMemberLimit: 3,
    automationLimit: 5,
    campaignLimit: 20,
  });

  return (
    <div className="space-y-8">
      {canWrite ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Create plan</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {(
              [
                ["key", "Key"],
                ["name", "Name"],
                ["monthlyPriceCents", "Monthly cents"],
                ["yearlyPriceCents", "Yearly cents"],
                ["contactLimit", "Contact limit"],
                ["emailLimit", "Email limit"],
                ["teamMemberLimit", "Team limit"],
                ["automationLimit", "Automation limit"],
                ["campaignLimit", "Campaign limit"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label>{label}</Label>
                <Input
                  value={String(draft[key])}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      [key]:
                        key === "key" || key === "name"
                          ? event.target.value
                          : Number(event.target.value || 0),
                    }))
                  }
                />
              </div>
            ))}
          </div>
          <Button
            className="mt-4"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await createAdminPlanAction(draft);
                if (!result.ok) {
                  toast.error(result.message ?? "Failed");
                  return;
                }
                setPlans((prev) => [...prev, result.plan as PlanRow]);
                toast.success("Plan created");
              })
            }
          >
            Create plan
          </Button>
        </section>
      ) : null}

      {plans.map((plan) => (
        <section key={plan.id} className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{plan.name}</h3>
              <p className="text-sm text-slate-500">Key: {plan.key}</p>
            </div>
            {canWrite ? (
              <Button
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const features = Array.isArray(plan.features)
                      ? plan.features.filter((item): item is string => typeof item === "string")
                      : String(plan.features || "")
                          .split(",")
                          .map((item) => item.trim())
                          .filter(Boolean);
                    const result = await updateAdminPlanAction({
                      planId: plan.id,
                      name: plan.name,
                      description: plan.description,
                      monthlyPriceCents: plan.monthlyPriceCents,
                      yearlyPriceCents: plan.yearlyPriceCents,
                      contactLimit: plan.contactLimit,
                      emailLimit: plan.emailLimit,
                      teamMemberLimit: plan.teamMemberLimit,
                      automationLimit: plan.automationLimit,
                      campaignLimit: plan.campaignLimit,
                      features,
                      stripePriceIdMonthly: plan.stripePriceIdMonthly,
                      stripePriceIdYearly: plan.stripePriceIdYearly,
                      isActive: plan.isActive,
                      isPublic: plan.isPublic,
                      sortOrder: plan.sortOrder,
                    });
                    if (!result.ok) {
                      toast.error(result.message ?? "Failed");
                      return;
                    }
                    toast.success("Plan saved");
                  })
                }
              >
                Save
              </Button>
            ) : null}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {(
              [
                ["name", "Name"],
                ["monthlyPriceCents", "Monthly cents"],
                ["yearlyPriceCents", "Yearly cents"],
                ["contactLimit", "Contacts"],
                ["emailLimit", "Emails"],
                ["teamMemberLimit", "Team"],
                ["automationLimit", "Automations"],
                ["campaignLimit", "Campaigns"],
                ["stripePriceIdMonthly", "Stripe monthly price"],
                ["stripePriceIdYearly", "Stripe yearly price"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label>{label}</Label>
                <Input
                  disabled={!canWrite}
                  value={String(plan[key] ?? "")}
                  onChange={(event) =>
                    setPlans((prev) =>
                      prev.map((row) =>
                        row.id === plan.id
                          ? {
                              ...row,
                              [key]:
                                typeof plan[key] === "number"
                                  ? Number(event.target.value || 0)
                                  : event.target.value,
                            }
                          : row,
                      ),
                    )
                  }
                />
              </div>
            ))}
            <div className="space-y-1.5">
              <Label>Features (comma-separated)</Label>
              <Input
                disabled={!canWrite}
                value={
                  Array.isArray(plan.features)
                    ? plan.features.join(", ")
                    : String(plan.features ?? "")
                }
                onChange={(event) =>
                  setPlans((prev) =>
                    prev.map((row) =>
                      row.id === plan.id ? { ...row, features: event.target.value } : row,
                    ),
                  )
                }
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                disabled={!canWrite}
                checked={plan.isActive}
                onCheckedChange={(checked) =>
                  setPlans((prev) =>
                    prev.map((row) =>
                      row.id === plan.id ? { ...row, isActive: Boolean(checked) } : row,
                    ),
                  )
                }
              />
              Active
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                disabled={!canWrite}
                checked={plan.isPublic}
                onCheckedChange={(checked) =>
                  setPlans((prev) =>
                    prev.map((row) =>
                      row.id === plan.id ? { ...row, isPublic: Boolean(checked) } : row,
                    ),
                  )
                }
              />
              Public
            </label>
          </div>
        </section>
      ))}
    </div>
  );
}
