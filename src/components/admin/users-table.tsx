"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  reactivateUserAction,
  suspendUserAction,
} from "@/server/actions/admin";

type UserRow = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  platformRole: string;
  suspendedAt: string | null;
  createdAt: string;
  _count: { members: number; sessions: number };
};

export function AdminUsersTable({
  initialItems,
  initialTotal,
  canWrite,
}: {
  initialItems: UserRow[];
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
          router.push(`/admin/users?q=${encodeURIComponent(q)}`);
        }}
      >
        <Input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search name or email"
        />
        <Button type="submit">Search</Button>
      </form>

      <p className="text-sm text-slate-500">{initialTotal} users</p>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Orgs</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((user) => (
              <tr key={user.id} className="border-b border-slate-100">
                <td className="px-4 py-3">
                  <Link href={`/admin/users/${user.id}`} className="font-medium text-emerald-700 hover:underline">
                    {user.name}
                  </Link>
                  <p className="text-xs text-slate-500">{user.email}</p>
                </td>
                <td className="px-4 py-3">{user.platformRole}</td>
                <td className="px-4 py-3">{user._count.members}</td>
                <td className="px-4 py-3">
                  {user.suspendedAt ? (
                    <span className="text-red-600">Suspended</span>
                  ) : (
                    <span className="text-emerald-700">Active</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {canWrite ? (
                    user.suspendedAt ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await reactivateUserAction(user.id);
                            if (!result.ok) {
                              toast.error(result.message ?? "Failed");
                              return;
                            }
                            setItems((prev) =>
                              prev.map((row) =>
                                row.id === user.id ? { ...row, suspendedAt: null } : row,
                              ),
                            );
                            toast.success("User reactivated");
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
                            const result = await suspendUserAction({
                              userId: user.id,
                              reason: "Suspended from admin panel",
                            });
                            if (!result.ok) {
                              toast.error(result.message ?? "Failed");
                              return;
                            }
                            setItems((prev) =>
                              prev.map((row) =>
                                row.id === user.id
                                  ? { ...row, suspendedAt: new Date().toISOString() }
                                  : row,
                              ),
                            );
                            toast.success("User suspended");
                          })
                        }
                      >
                        Suspend
                      </Button>
                    )
                  ) : (
                    <Link href={`/admin/users/${user.id}`} className="text-emerald-700 hover:underline">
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
