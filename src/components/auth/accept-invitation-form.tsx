"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { acceptTeamInvitationAction } from "@/server/actions/team";

export function AcceptInvitationForm({
  invitationId,
  organizationName,
  role,
  email,
  expired,
  status,
}: {
  invitationId: string;
  organizationName: string;
  role: string;
  email: string;
  expired: boolean;
  status: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(false);
  const disabled = expired || status !== "pending" || done;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
        <p>
          You were invited to <span className="font-medium text-slate-900">{organizationName}</span> as{" "}
          <span className="font-medium text-slate-900">{role}</span>.
        </p>
        <p className="mt-2">Invitation email: {email}</p>
        {expired ? <p className="mt-2 text-red-600">This invitation has expired.</p> : null}
        {status !== "pending" && !expired ? (
          <p className="mt-2 text-amber-700">Invitation status: {status}</p>
        ) : null}
      </div>
      <Button
        className="w-full"
        disabled={disabled || pending}
        onClick={() =>
          startTransition(async () => {
            const result = await acceptTeamInvitationAction(invitationId);
            if (!result.ok) {
              toast.error(result.message);
              return;
            }
            setDone(true);
            toast.success("Joined workspace");
            router.push("/dashboard");
            router.refresh();
          })
        }
      >
        {done ? "Joined" : "Accept invitation"}
      </Button>
    </div>
  );
}
