"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatNumber } from "@/lib/utils/format";
import { createEmptyFormDocument } from "@/lib/signup-forms/document";
import {
  createSignupFormAction,
  deleteSignupFormAction,
  publishSignupFormAction,
  unpublishSignupFormAction,
} from "@/server/actions/signup-forms";

export type SignupFormListItem = {
  id: string;
  name: string;
  status: string;
  formType: string;
  submissionCount: number;
  updatedAt: string;
};

export function SignupFormsList({ forms }: { forms: SignupFormListItem[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(forms);
  const [pending, startTransition] = useTransition();

  function createBlank(formType: SignupFormListItem["formType"] = "embedded") {
    startTransition(async () => {
      const result = await createSignupFormAction({
        name: `Untitled form ${new Date().toLocaleString()}`,
        formType: formType as "embedded",
        formJson: createEmptyFormDocument(formType as "embedded"),
      });
      if (!result.ok) {
        toast.error(result.message ?? "Could not create form");
        return;
      }
      router.push(`/signup-forms/${result.data.id}/edit`);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Signup Forms</h1>
          <p className="mt-1 text-sm text-slate-500">
            Build embeddable, popup, and landing-page forms with consent and double opt-in.
          </p>
        </div>
        <Button disabled={pending} onClick={() => createBlank("embedded")}>
          <Plus className="mr-2 h-4 w-4" />
          New form
        </Button>
      </div>

      <section className="flex flex-wrap gap-2">
        {(["embedded", "popup", "inline", "floating", "landing_page"] as const).map((type) => (
          <Button key={type} variant="outline" size="sm" disabled={pending} onClick={() => createBlank(type)}>
            {type.replace("_", " ")}
          </Button>
        ))}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80 text-xs uppercase tracking-wide text-slate-400">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Submissions</th>
              <th className="px-4 py-3 font-medium">Updated</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-slate-50 last:border-0">
                <td className="px-4 py-3">
                  <Link href={`/signup-forms/${row.id}/edit`} className="font-medium text-slate-900 hover:text-emerald-700">
                    {row.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-slate-600">{row.formType}</td>
                <td className="px-4 py-3">
                  <Badge variant={row.status === "published" ? "default" : "secondary"}>{row.status}</Badge>
                </td>
                <td className="px-4 py-3">{formatNumber(row.submissionCount)}</td>
                <td className="px-4 py-3 text-slate-600">{formatDateTime(row.updatedAt)}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/f/${row.id}`} target="_blank">
                        Public
                      </Link>
                    </Button>
                    {row.status === "published" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await unpublishSignupFormAction(row.id);
                            if (!result.ok) toast.error(result.message ?? "Unpublish failed");
                            else {
                              toast.success("Unpublished");
                              setRows((prev) =>
                                prev.map((item) =>
                                  item.id === row.id ? { ...item, status: "draft" } : item,
                                ),
                              );
                            }
                          })
                        }
                      >
                        Unpublish
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await publishSignupFormAction(row.id);
                            if (!result.ok) toast.error(result.message ?? "Publish failed");
                            else {
                              toast.success("Published");
                              setRows((prev) =>
                                prev.map((item) =>
                                  item.id === row.id ? { ...item, status: "published" } : item,
                                ),
                              );
                            }
                          })
                        }
                      >
                        Publish
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={pending || row.status === "published"}
                      onClick={() => {
                        if (!window.confirm("Delete this form?")) return;
                        startTransition(async () => {
                          const result = await deleteSignupFormAction(row.id);
                          if (!result.ok) toast.error(result.message ?? "Delete failed");
                          else {
                            setRows((prev) => prev.filter((item) => item.id !== row.id));
                            toast.success("Deleted");
                          }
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
          <div className="px-4 py-12 text-center text-sm text-slate-500">No signup forms yet.</div>
        ) : null}
      </section>
    </div>
  );
}
