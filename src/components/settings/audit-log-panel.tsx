"use client";

import { Fragment, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  exportWorkspaceAuditLogsAction,
  listWorkspaceAuditLogsAction,
} from "@/server/actions/audit";

type AuditRow = {
  id: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  metadata: unknown;
  ipAddress: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string } | null;
};

export function AuditLogPanel({
  initialRows,
  initialTotal,
  initialPage,
  initialPageSize,
}: {
  initialRows: AuditRow[];
  initialTotal: number;
  initialPage: number;
  initialPageSize: number;
}) {
  const [rows, setRows] = useState(initialRows);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(initialPage);
  const [pageSize] = useState(initialPageSize);
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const [resourceType, setResourceType] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function load(nextPage = page) {
    startTransition(async () => {
      const result = await listWorkspaceAuditLogsAction({
        page: nextPage,
        pageSize,
        q: q || undefined,
        action: action || undefined,
        resourceType: resourceType || undefined,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setRows(
        result.data.rows.map((row) => ({
          ...row,
          createdAt: new Date(row.createdAt).toISOString(),
        })),
      );
      setTotal(result.data.total);
      setPage(result.data.page);
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4">
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="audit-q">Search</Label>
          <Input
            id="audit-q"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Action, actor, resource…"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="audit-action">Action contains</Label>
          <Input id="audit-action" value={action} onChange={(event) => setAction(event.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="audit-resource">Resource type</Label>
          <Input
            id="audit-resource"
            value={resourceType}
            onChange={(event) => setResourceType(event.target.value)}
            placeholder="campaign, member…"
          />
        </div>
        <div className="md:col-span-4 flex flex-wrap gap-2">
          <Button disabled={pending} onClick={() => load(1)}>
            Apply filters
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await exportWorkspaceAuditLogsAction({
                  q: q || undefined,
                  action: action || undefined,
                  resourceType: resourceType || undefined,
                });
                if (!result.ok) {
                  toast.error(result.message);
                  return;
                }
                const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const anchor = document.createElement("a");
                anchor.href = url;
                anchor.download = `mailflow-audit-${new Date().toISOString().slice(0, 10)}.csv`;
                anchor.click();
                URL.revokeObjectURL(url);
              })
            }
          >
            Export CSV
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Actor</th>
              <th className="px-4 py-3 font-medium">Resource</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No audit events for this workspace yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <Fragment key={row.id}>
                  <tr className="align-top">
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{row.action}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.user ? (
                        <div>
                          <div>{row.user.name}</div>
                          <div className="text-xs text-slate-400">{row.user.email}</div>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>{row.resourceType ?? "—"}</div>
                      <div className="text-xs text-slate-400 break-all">{row.resourceId}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setExpandedId((current) => (current === row.id ? null : row.id))}
                      >
                        {expandedId === row.id ? "Hide" : "Details"}
                      </Button>
                    </td>
                  </tr>
                  {expandedId === row.id ? (
                    <tr>
                      <td colSpan={5} className="bg-slate-50 px-4 py-3">
                        <pre className="overflow-auto rounded-md border border-slate-200 bg-white p-3 text-xs text-slate-700">
                          {JSON.stringify(
                            {
                              metadata: row.metadata,
                              ipAddress: row.ipAddress,
                            },
                            null,
                            2,
                          )}
                        </pre>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>
          Page {page} of {totalPages} · {total} events
        </span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={pending || page <= 1} onClick={() => load(page - 1)}>
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={pending || page >= totalPages}
            onClick={() => load(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
