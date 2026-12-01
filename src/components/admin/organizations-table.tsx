"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  reactivateOrganizationAction,
  suspendOrganizationAction,
} from "@/server/actions/admin";

type OrgRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
  billing: { plan: string; status: string } | null;
  _count: { members: number; contacts: number; campaigns: number; automations: number };
};

export function AdminOrganizationsTable({
  initialItems,
  initialTotal,
  canWrite,
}: {
  initialItems: OrgRow[];
  initialTotal: number;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [pending, startTransition] = useTransition();
  const [items, setItems] = useState(initialItems);

  return (
    <div className="space-y-4">
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          router.push(`/admin/organizations?q=${encodeURIComponent(q)}`);
        }}
      >
        <Input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search orgs" />
        <Button type="submit">Search</Button>
      </form>
      <p className="text-sm text-slate-500">{initialTotal} organizations</p>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Organization</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 font-medium">Members</th>
              <th className="px-4 py-3 font-medium">Contacts</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((org) => (
              <tr key={org.id} className="border-b border-slate-100">
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/organizations/${org.id}`}
                    className="font-medium text-emerald-700 hover:underline"
                  >
                    {org.name}
                  </Link>
                  <p className="text-xs text-slate-500">{org.slug}</p>
                </td>
                <td className="px-4 py-3">
                  {org.billing ? `${org.billing.plan} (${org.billing.status})` : "n/a"}
                </td>
                <td className="px-4 py-3">{org._count.members}</td>
                <td className="px-4 py-3">{org._count.contacts}</td>
                <td className="px-4 py-3">
                  {org.status === "suspended" ? (
                    <span className="text-red-600">Suspended</span>
                  ) : (
                    <span className="text-emerald-700">Active</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {canWrite ? (
                    org.status === "suspended" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await reactivateOrganizationAction(org.id);
                            if (!result.ok) {
                              toast.error(result.message ?? "Failed");
                              return;
                            }
                            setItems((prev) =>
                              prev.map((row) =>
                                row.id === org.id ? { ...row, status: "active" } : row,
                              ),
                            );
                            toast.success("Organization reactivated");
                          })
                        }
                      >
                        Reactivate
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await suspendOrganizationAction({
                              organizationId: org.id,
                            });
                            if (!result.ok) {
                              toast.error(result.message ?? "Failed");
                              return;
                            }
                            setItems((prev) =>
                              prev.map((row) =>
                                row.id === org.id ? { ...row, status: "suspended" } : row,
                              ),
                            );
                            toast.success("Organization suspended");
                          })
                        }
                      >
                        Suspend
                      </Button>
                    )
                  ) : (
                    <Link
                      href={`/admin/organizations/${org.id}`}
                      className="text-emerald-700 hover:underline"
                    >
                      View
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
