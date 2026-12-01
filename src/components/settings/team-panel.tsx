"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  cancelTeamInvitationAction,
  inviteTeamMemberAction,
  removeTeamMemberAction,
  updateTeamMemberRoleAction,
} from "@/server/actions/team";
import { hasWorkspacePermission } from "@/lib/auth/workspace-rbac";

type MemberRow = {
  id: string;
  role: "owner" | "admin" | "member";
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
  };
};

type InvitationRow = {
  id: string;
  email: string;
  role: "owner" | "admin" | "member";
  status: string;
  expiresAt: string;
  inviter: { name: string; email: string } | null;
};

export function TeamPanel({
  currentUserId,
  currentRole,
  initialMembers,
  initialInvitations,
  usage,
}: {
  currentUserId: string;
  currentRole: string;
  initialMembers: MemberRow[];
  initialInvitations: InvitationRow[];
  usage: { teamMembers: number; teamMemberLimit: number; pendingInvitations: number };
}) {
  const [members, setMembers] = useState(initialMembers);
  const [invitations, setInvitations] = useState(initialInvitations);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"admin" | "member">("member");
  const [pending, startTransition] = useTransition();
  const canManage = hasWorkspacePermission(currentRole, "team:manage");
  const seatsLeft = Math.max(0, usage.teamMemberLimit - usage.teamMembers);

  const roleOptions = useMemo(() => {
    if (currentRole === "owner") return ["owner", "admin", "member"] as const;
    return ["admin", "member"] as const;
  }, [currentRole]);

  function refreshFromInvite(result: { id: string; email: string; role: string; expiresAt: Date | string }) {
    setInvitations((prev) => [
      {
        id: result.id,
        email: result.email,
        role: (result.role as "admin" | "member") ?? "member",
        status: "pending",
        expiresAt: typeof result.expiresAt === "string" ? result.expiresAt : result.expiresAt.toISOString(),
        inviter: null,
      },
      ...prev.filter((row) => row.email !== result.email),
    ]);
  }

  return (
    <div className="space-y-8">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Seat usage</h2>
            <p className="mt-1 text-sm text-slate-500">
              {usage.teamMembers} / {usage.teamMemberLimit} members · {usage.pendingInvitations} pending
              invites · {seatsLeft} seats left
            </p>
          </div>
        </div>
      </div>

      {canManage ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Invite teammate</h2>
            <p className="mt-1 text-sm text-slate-500">
              Invites expire in 48 hours. Recipients accept at /accept-invitation.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-[1fr_160px_auto]">
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Email</Label>
              <Input
                id="invite-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="teammate@company.com"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select value={inviteRole} onValueChange={(value) => setInviteRole(value as "admin" | "member")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {currentRole === "owner" ? <SelectItem value="admin">Admin</SelectItem> : null}
                  <SelectItem value="member">Member</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button
                disabled={pending || !email || seatsLeft <= 0}
                onClick={() =>
                  startTransition(async () => {
                    const result = await inviteTeamMemberAction({ email, role: inviteRole });
                    if (!result.ok) {
                      toast.error(result.message);
                      return;
                    }
                    toast.success("Invitation sent");
                    setEmail("");
                    const invited = result.invitation as {
                      id: string;
                      email: string;
                      role: string;
                      expiresAt: Date | string;
                    };
                    refreshFromInvite(invited);
                  })
                }
              >
                Send invite
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Members</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {members.map((member) => (
            <div key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div>
                <p className="text-sm font-medium text-slate-900">{member.user.name}</p>
                <p className="text-xs text-slate-500">{member.user.email}</p>
              </div>
              <div className="flex items-center gap-2">
                {canManage && member.user.id !== currentUserId ? (
                  <Select
                    value={member.role}
                    onValueChange={(value) =>
                      startTransition(async () => {
                        const result = await updateTeamMemberRoleAction({
                          memberId: member.id,
                          role: value as "owner" | "admin" | "member",
                        });
                        if (!result.ok) {
                          toast.error(result.message);
                          return;
                        }
                        setMembers((prev) =>
                          prev.map((row) =>
                            row.id === member.id ? { ...row, role: value as MemberRow["role"] } : row,
                          ),
                        );
                        toast.success("Role updated");
                      })
                    }
                  >
                    <SelectTrigger className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roleOptions.map((role) => (
                        <SelectItem key={role} value={role}>
                          {role}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="rounded-md bg-slate-100 px-2 py-1 text-xs capitalize text-slate-700">
                    {member.role}
                  </span>
                )}
                {canManage && member.user.id !== currentUserId ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const result = await removeTeamMemberAction(member.id);
                        if (!result.ok) {
                          toast.error(result.message);
                          return;
                        }
                        setMembers((prev) => prev.filter((row) => row.id !== member.id));
                        toast.success("Member removed");
                      })
                    }
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Pending invitations</h2>
        </div>
        {invitations.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-500">No pending invitations.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {invitations.map((invitation) => (
              <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">{invitation.email}</p>
                  <p className="text-xs text-slate-500">
                    Role {invitation.role} · expires {new Date(invitation.expiresAt).toLocaleString()}
                  </p>
                </div>
                {canManage ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const result = await cancelTeamInvitationAction(invitation.id);
                        if (!result.ok) {
                          toast.error(result.message);
                          return;
                        }
                        setInvitations((prev) => prev.filter((row) => row.id !== invitation.id));
                        toast.success("Invitation cancelled");
                      })
                    }
                  >
                    Cancel
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
