"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createAbuseReportAction,
  resolveAbuseReportAction,
} from "@/server/actions/admin";

export function CompliancePanel({
  overview,
  suppressions,
  unsubscribes,
  bounces,
  complaints,
  consent,
  abuseReports,
  canWrite,
}: {
  overview: Record<string, number>;
  suppressions: Array<{
    id: string;
    email: string;
    status: string;
    organization: { name: string };
  }>;
  unsubscribes: Array<{
    id: string;
    email: string;
    unsubscribedAt: string | null;
    organization: { name: string };
  }>;
  bounces: Array<{
    id: string;
    type: string;
    createdAt: string;
    contactId: string | null;
    organization: { name: string };
  }>;
  complaints: Array<{
    id: string;
    createdAt: string;
    contactId: string | null;
    organization: { name: string };
  }>;
  consent: Array<{
    id: string;
    status: string;
    source: string | null;
    createdAt: string;
    contact: { email: string };
    organization: { name: string };
  }>;
  abuseReports: Array<{
    id: string;
    subject: string;
    status: string;
    details: string | null;
    organization: { name: string } | null;
  }>;
  canWrite: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Object.entries(overview).map(([key, value]) => (
          <div key={key} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">{key}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{value.toLocaleString()}</p>
          </div>
        ))}
      </div>

      {canWrite ? (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Create abuse report</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Subject</Label>
              <Input value={subject} onChange={(event) => setSubject(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Details</Label>
              <Input value={details} onChange={(event) => setDetails(event.target.value)} />
            </div>
          </div>
          <Button
            className="mt-4"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await createAbuseReportAction({ subject, details });
                if (!result.ok) toast.error(result.message ?? "Failed");
                else {
                  toast.success("Abuse report created");
                  setSubject("");
                  setDetails("");
                }
              })
            }
          >
            Create report
          </Button>
        </section>
      ) : null}

      <RecordSection
        title="Abuse reports"
        rows={abuseReports.map((row) => ({
          id: row.id,
          primary: row.subject,
          secondary: `${row.organization?.name ?? "n/a"} · ${row.status}${row.details ? ` · ${row.details}` : ""}`,
          action:
            canWrite && row.status === "open"
              ? {
                  label: "Resolve",
                  onClick: () =>
                    startTransition(async () => {
                      const result = await resolveAbuseReportAction({
                        reportId: row.id,
                        resolution: "Resolved by platform admin",
                      });
                      if (!result.ok) toast.error(result.message ?? "Failed");
                      else toast.success("Resolved");
                    }),
                }
              : undefined,
        }))}
      />

      <RecordSection
        title="Suppression list"
        rows={suppressions.map((row) => ({
          id: row.id,
          primary: row.email,
          secondary: `${row.organization.name} · ${row.status}`,
        }))}
      />
      <RecordSection
        title="Unsubscribe records"
        rows={unsubscribes.map((row) => ({
          id: row.id,
          primary: row.email,
          secondary: `${row.organization.name} · ${row.unsubscribedAt ?? "n/a"}`,
        }))}
      />
      <RecordSection
        title="Bounce records"
        rows={bounces.map((row) => ({
          id: row.id,
          primary: `${row.type} · contact ${row.contactId ?? "n/a"}`,
          secondary: `${row.organization.name} · ${row.createdAt}`,
        }))}
      />
      <RecordSection
        title="Complaint records"
        rows={complaints.map((row) => ({
          id: row.id,
          primary: `complaint · contact ${row.contactId ?? "n/a"}`,
          secondary: `${row.organization.name} · ${row.createdAt}`,
        }))}
      />
      <RecordSection
        title="Consent history"
        rows={consent.map((row) => ({
          id: row.id,
          primary: `${row.contact.email} · ${row.status}`,
          secondary: `${row.organization.name} · ${row.source ?? "n/a"} · ${row.createdAt}`,
        }))}
      />
    </div>
  );
}

function RecordSection({
  title,
  rows,
}: {
  title: string;
  rows: Array<{
    id: string;
    primary: string;
    secondary: string;
    action?: { label: string; onClick: () => void };
  }>;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <ul className="mt-4 space-y-2 text-sm">
        {rows.length === 0 ? (
          <li className="text-slate-500">No records.</li>
        ) : (
          rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-2"
            >
              <div>
                <p className="font-medium text-slate-900">{row.primary}</p>
                <p className="text-slate-500">{row.secondary}</p>
              </div>
              {row.action ? (
                <Button size="sm" variant="outline" onClick={row.action.onClick}>
                  {row.action.label}
                </Button>
              ) : null}
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
