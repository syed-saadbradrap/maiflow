"use client";

import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown, Building2 } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Workspace = {
  id: string;
  name: string;
  slug: string;
  role: string;
};

export function WorkspaceSwitcher({
  workspaces,
  activeOrganizationId,
}: {
  workspaces: Workspace[];
  activeOrganizationId: string;
}) {
  const router = useRouter();
  const active = workspaces.find((w) => w.id === activeOrganizationId) ?? workspaces[0];

  async function switchWorkspace(organizationId: string) {
    if (organizationId === activeOrganizationId) return;
    const { error } = await authClient.organization.setActive({
      organizationId,
    });
    if (error) {
      toast.error(error.message ?? "Unable to switch workspace");
      return;
    }
    toast.success("Workspace switched");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="h-9 max-w-[220px] justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <Building2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span className="truncate">{active?.name ?? "Select workspace"}</span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {workspaces.map((workspace) => (
          <DropdownMenuItem
            key={workspace.id}
            onClick={() => switchWorkspace(workspace.id)}
            className="justify-between"
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{workspace.name}</p>
              <p className="truncate text-xs text-slate-500">
                {workspace.slug} · {workspace.role}
              </p>
            </div>
            {workspace.id === activeOrganizationId ? <Check className="h-4 w-4 text-emerald-600" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
