"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatNumber } from "@/lib/utils/format";
import { getAutomationStarters } from "@/lib/automations/templates";
import {
  createFromStarterAutomationAction,
  deleteAutomationAction,
  duplicateAutomationAction,
} from "@/server/actions/automations";
import { createEmptyWorkflow } from "@/lib/automations/document";
import { createAutomationAction } from "@/server/actions/automations";

export type AutomationListItem = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  triggerType: string;
  enrolledCount: number;
  activeCount: number;
  emailsSent: number;
  updatedAt: string;
};

const STATUS_VARIANT: Record<string, "default" | "secondary" | "warning" | "outline" | "danger"> = {
  draft: "secondary",
  active: "default",
  paused: "warning",
  stopped: "outline",
  archived: "outline",
};

export function AutomationsList({ automations }: { automations: AutomationListItem[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(automations);
  const [pending, startTransition] = useTransition();
  const starters = getAutomationStarters();

  function createBlank() {
    startTransition(async () => {
      const workflow = createEmptyWorkflow("manual");
      const result = await createAutomationAction({
        name: `Untitled automation ${new Date().toLocaleString()}`,
        description: null,
        triggerType: "manual",
        workflowJson: workflow,
        timezone: "UTC",
        allowReentry: false,
        exitOnUnsubscribe: true,
        maxStepsPerRun: 100,
      });
      if (!result.ok) {
        toast.error(result.message ?? "Could not create automation");
        return;
      }
      router.push(`/automations/${result.data.id}/edit`);
    });
  }

  function createStarter(key: string) {
    startTransition(async () => {
      const result = await createFromStarterAutomationAction(key);
      if (!result.ok) {
        toast.error(result.message ?? "Could not create from template");
        return;
      }
      router.push(`/automations/${result.data.id}/edit`);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Automations</h1>
          <p className="mt-1 text-sm text-slate-500">
            Visual workflows for welcome sequences, nurture drips, and lifecycle journeys.
          </p>
        </div>
        <Button disabled={pending} onClick={createBlank}>
          <Plus className="mr-2 h-4 w-4" />
          New automation
        </Button>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Start from a template</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {starters.map((starter) => (
            <button
              key={starter.key}
              type="button"
              disabled={pending}
              onClick={() => createStarter(starter.key)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-4 text-left hover:border-emerald-300 hover:bg-emerald-50"
            >
              <div className="text-sm font-medium text-slate-900">{starter.name}</div>
              <div className="mt-1 text-xs text-slate-500">{starter.description}</div>
            </button>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[800px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80 text-xs uppercase tracking-wide text-slate-400">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Trigger</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Enrolled</th>
              <th className="px-4 py-3 font-medium">Active</th>
              <th className="px-4 py-3 font-medium">Emails</th>
              <th className="px-4 py-3 font-medium">Updated</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-slate-50 last:border-0">
                <td className="px-4 py-3">
                  <Link href={`/automations/${row.id}`} className="font-medium text-slate-900 hover:text-emerald-700">
                    {row.name}
                  </Link>
                  <div className="text-xs text-slate-500">{row.description}</div>
                </td>
                <td className="px-4 py-3 text-slate-600">{row.triggerType}</td>
                <td className="px-4 py-3">
                  <Badge variant={STATUS_VARIANT[row.status] ?? "outline"}>{row.status}</Badge>
                </td>
                <td className="px-4 py-3">{formatNumber(row.enrolledCount)}</td>
                <td className="px-4 py-3">{formatNumber(row.activeCount)}</td>
                <td className="px-4 py-3">{formatNumber(row.emailsSent)}</td>
                <td className="px-4 py-3 text-slate-600">{formatDateTime(row.updatedAt)}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/automations/${row.id}/edit`}>Edit</Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const result = await duplicateAutomationAction(row.id);
                          if (!result.ok) {
                            toast.error(result.message ?? "Duplicate failed");
                            return;
                          }
                          router.push(`/automations/${result.data.id}/edit`);
                        })
                      }
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={pending || row.status === "active"}
                      onClick={() => {
                        if (!window.confirm("Delete this automation?")) return;
                        startTransition(async () => {
                          const result = await deleteAutomationAction(row.id);
                          if (!result.ok) {
                            toast.error(result.message ?? "Delete failed");
                            return;
                          }
                          setRows((prev) => prev.filter((item) => item.id !== row.id));
                          toast.success("Automation deleted");
                        });
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {rows.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-slate-500">
            No automations yet. Create a blank workflow or start from a template.
          </div>
        ) : null}
      </section>
    </div>
  );
}
