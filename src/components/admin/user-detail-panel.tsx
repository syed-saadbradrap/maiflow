"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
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
  reactivateUserAction,
  setMemberRoleAction,
  setPlatformRoleAction,
  suspendUserAction,
} from "@/server/actions/admin";

type Membership = {
  id: string;
  role: string;
  organizationId: string;
  organization: {
    id: string;
    name: string;
    slug: string;
    status: string;
    billing: { plan: string; status: string } | null;
    _count: { contacts: number; campaigns: number; members: number };
  };
};

export function UserDetailPanel({
  user,
  memberships,
  usageByOrg,
  canWrite,
  canRoles,
}: {
  user: {
    id: string;
    name: string;
    email: string;
    platformRole: string;
    suspendedAt: string | null;
    suspendedReason: string | null;
    emailVerified: boolean;
    createdAt: string;
  };
  memberships: Membership[];
  usageByOrg: Array<{
    organizationId: string;
    usage: {
      contacts: number;
      emailsSent: number;
      campaignsCreated: number;
      automationsActive: number;
      teamMembers: number;
      limits: Record<string, number>;
    };
  }>;
  canWrite: boolean;
  canRoles: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [platformRole, setPlatformRole] = useState(user.platformRole);
  const [suspendedAt, setSuspendedAt] = useState(user.suspendedAt);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{user.name}</h1>
            <p className="text-sm text-slate-500">{user.email}</p>
            <p className="mt-2 text-sm text-slate-600">
              Platform role: {platformRole} · verified {user.emailVerified ? "yes" : "no"} · created{" "}
              {new Date(user.createdAt).toLocaleString()}
            </p>
            {suspendedAt ? (
              <p className="mt-2 text-sm text-red-600">
                Suspended {new Date(suspendedAt).toLocaleString()}
                {user.suspendedReason ? ` — ${user.suspendedReason}` : ""}
              </p>
            ) : null}
          </div>
          {canWrite ? (
            <div className="flex gap-2">
              {suspendedAt ? (
                <Button
                  disabled={pending}
                  onClick={() =>
                      startTransition(async () => {
                      const result = await reactivateUserAction(user.id);
                      if (!result.ok) {
                        toast.error(result.message ?? "Failed");
                        return;
                      }
                      setSuspendedAt(null);
                      toast.success("Reactivated");
                    })
                  }
                >
                  Reactivate
                </Button>
              ) : (
                <Button
                  variant="destructive"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await suspendUserAction({ userId: user.id });
                      if (!result.ok) {
                        toast.error(result.message ?? "Failed");
                        return;
                      }
                      setSuspendedAt(new Date().toISOString());
                      toast.success("Suspended");
                    })
                  }
                >
                  Suspend
                </Button>
              )}
            </div>
          ) : null}
        </div>

        {canRoles ? (
          <div className="mt-5 flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label>Platform role</Label>
              <Select value={platformRole} onValueChange={setPlatformRole}>
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">none</SelectItem>
                  <SelectItem value="support">support</SelectItem>
                  <SelectItem value="admin">admin</SelectItem>
                  <SelectItem value="super_admin">super_admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await setPlatformRoleAction({
                    userId: user.id,
                    platformRole,
                  });
                  if (!result.ok) {
                    toast.error(result.message ?? "Failed");
                    return;
                  }
                  toast.success("Role updated");
                })
              }
            >
              Save role
            </Button>
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Organizations</h2>
        <div className="mt-4 space-y-4">
          {memberships.map((membership) => {
            const usage = usageByOrg.find((row) => row.organizationId === membership.organizationId)?.usage;
            return (
              <div key={membership.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Link
                      href={`/admin/organizations/${membership.organization.id}`}
                      className="font-medium text-emerald-700 hover:underline"
                    >
                      {membership.organization.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {membership.organization.slug} · org {membership.organization.status} · plan{" "}
                      {membership.organization.billing?.plan ?? "n/a"}
                    </p>
                  </div>
                  {canWrite ? (
                    <Select
                      defaultValue={membership.role}
                      onValueChange={(role) =>
                        startTransition(async () => {
                          const result = await setMemberRoleAction({
                            organizationId: membership.organizationId,
                            userId: user.id,
                            role: role as "owner" | "admin" | "member",
                          });
                          if (!result.ok) {
                            toast.error(result.message ?? "Failed");
                            return;
                          }
                          toast.success("Membership role updated");
                        })
                      }
                    >
                      <SelectTrigger className="w-36">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="owner">owner</SelectItem>
                        <SelectItem value="admin">admin</SelectItem>
                        <SelectItem value="member">member</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="text-sm text-slate-600">{membership.role}</span>
                  )}
                </div>
                {usage ? (
                  <p className="mt-3 text-sm text-slate-600">
                    Usage: {usage.contacts}/{usage.limits.contactLimit} contacts · {usage.emailsSent}/
                    {usage.limits.emailLimit} emails · {usage.campaignsCreated}/
                    {usage.limits.campaignLimit} campaigns · {usage.teamMembers}/
                    {usage.limits.teamMemberLimit} seats
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
