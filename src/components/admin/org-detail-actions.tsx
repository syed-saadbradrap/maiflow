"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  reactivateOrganizationAction,
  suspendOrganizationAction,
} from "@/server/actions/admin";

export function OrgDetailActions({
  organizationId,
  status,
}: {
  organizationId: string;
  status: string;
}) {
  const [pending, startTransition] = useTransition();

  if (status === "suspended") {
    return (
      <Button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await reactivateOrganizationAction(organizationId);
            if (!result.ok) toast.error(result.message ?? "Failed");
            else toast.success("Organization reactivated");
          })
        }
      >
        Reactivate organization
      </Button>
    );
  }

  return (
    <Button
      variant="destructive"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await suspendOrganizationAction({ organizationId });
          if (!result.ok) toast.error(result.message ?? "Failed");
          else toast.success("Organization suspended");
        })
      }
    >
      Suspend organization
    </Button>
  );
}
