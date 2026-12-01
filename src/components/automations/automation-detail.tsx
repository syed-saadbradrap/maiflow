"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime, formatNumber } from "@/lib/utils/format";
import {
  activateAutomationAction,
  enrollContactAction,
  pauseAutomationAction,
  resumeAutomationAction,
  stopAutomationAction,
} from "@/server/actions/automations";

type Analytics = {
  enrolled: number;
  active: number;
  waiting: number;
  completed: number;
  exited: number;
  failed: number;
  emailsSent: number;
  emailsOpened: number;
  emailsClicked: number;
  dropOffs: number;
};

type EnrollmentRow = {
  id: string;
  status: string;
  triggerType: string;
  enrolledAt: string;
  emailsSent: number;
  contact: { id: string; email: string; firstName: string | null; lastName: string | null };
};

export function AutomationDetail(props: {
  automation: {
    id: string;
    name: string;
    description: string | null;
    status: string;
    triggerType: string;
    version: number;
    timezone: string;
  };
  analytics: Analytics;
  enrollments: EnrollmentRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [contactId, setContactId] = useState("");

  function run(action: () => Promise<{ ok: boolean; message?: string }>, success: string) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.message ?? "Action failed");
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold text-slate-900">{props.automation.name}</h1>
            <Badge>{props.automation.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {props.automation.description || "No description"} · trigger{" "}
            {props.automation.triggerType} · v{props.automation.version}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={`/automations/${props.automation.id}/edit`}>Edit workflow</Link>
          </Button>
          {props.automation.status === "draft" || props.automation.status === "paused" ? (
            <Button
              disabled={pending}
              onClick={() =>
                run(
                  () =>
                    props.automation.status === "paused"
                      ? resumeAutomationAction(props.automation.id)
                      : activateAutomationAction(props.automation.id),
                  props.automation.status === "paused" ? "Resumed" : "Activated",
                )
              }
            >
              {props.automation.status === "paused" ? "Resume" : "Activate"}
            </Button>
          ) : null}
          {props.automation.status === "active" ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => run(() => pauseAutomationAction(props.automation.id), "Paused")}
            >
              Pause
            </Button>
          ) : null}
          {["active", "paused", "draft"].includes(props.automation.status) ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => run(() => stopAutomationAction(props.automation.id), "Stopped")}
            >
              Stop
            </Button>
          ) : null}
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Enrolled" value={formatNumber(props.analytics.enrolled)} />
        <Stat label="Active" value={formatNumber(props.analytics.active)} />
        <Stat label="Completed" value={formatNumber(props.analytics.completed)} />
        <Stat label="Emails sent" value={formatNumber(props.analytics.emailsSent)} />
        <Stat label="Drop-offs" value={formatNumber(props.analytics.dropOffs)} />
        <Stat label="Waiting" value={formatNumber(props.analytics.waiting)} />
        <Stat label="Failed" value={formatNumber(props.analytics.failed)} />
        <Stat label="Exited" value={formatNumber(props.analytics.exited)} />
        <Stat label="Opens" value={formatNumber(props.analytics.emailsOpened)} />
        <Stat label="Clicks" value={formatNumber(props.analytics.emailsClicked)} />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Manual enrollment</h2>
        <p className="mt-1 text-xs text-slate-500">
          Enroll a contact by ID for testing. Active workflows only.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Input
            className="max-w-sm"
            placeholder="Contact ID"
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
          />
          <Button
            disabled={pending || !contactId}
            onClick={() =>
              run(
                () => enrollContactAction(props.automation.id, { contactId }),
                "Contact enrolled",
              )
            }
          >
            Enroll
          </Button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">Recent enrollments</h2>
        <div className="mt-3 space-y-2">
          {props.enrollments.length === 0 ? (
            <p className="text-sm text-slate-500">No enrollments yet.</p>
          ) : (
            props.enrollments.map((enrollment) => (
              <div
                key={enrollment.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2"
              >
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    {enrollment.contact.email}
                  </div>
                  <div className="text-xs text-slate-500">
                    {enrollment.triggerType} · {formatDateTime(enrollment.enrolledAt)} · emails{" "}
                    {enrollment.emailsSent}
                  </div>
                </div>
                <Badge variant="outline">{enrollment.status}</Badge>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold text-slate-900">{value}</div>
    </div>
  );
}
