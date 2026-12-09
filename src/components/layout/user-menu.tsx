"use client";

import { useRouter } from "next/navigation";
import { LogOut, Settings, Shield, UserRound } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

export function UserMenu({
  name,
  email,
  image,
  platformRole,
}: {
  name: string;
  email: string;
  image?: string | null;
  platformRole?: string;
}) {
  const isPlatformAdmin = platformRole && platformRole !== "none";
  const router = useRouter();
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  async function handleLogout() {
    const { error } = await authClient.signOut();
    if (error) {
      toast.error(error.message ?? "Failed to sign out");
      return;
    }
    toast.success("Signed out");
    router.push("/login");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-9 gap-2 px-2" aria-label={`Account menu for ${name}`}>
          <Avatar className="h-7 w-7">
            {image ? <AvatarImage src={image} alt={name} /> : null}
            <AvatarFallback>{initials || "U"}</AvatarFallback>
          </Avatar>
          <span className="hidden max-w-[140px] truncate text-sm font-medium md:inline">{name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <div className="space-y-0.5">
            <p className="text-sm font-medium">{name}</p>
            <p className="text-xs font-normal text-slate-500">{email}</p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/settings")}>
          <Settings className="h-4 w-4" />
          Settings
        </DropdownMenuItem>
        {isPlatformAdmin ? (
          <DropdownMenuItem onClick={() => router.push("/admin")}>
            <Shield className="h-4 w-4" />
            Platform admin
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem disabled>
          <UserRound className="h-4 w-4" />
          Profile (soon)
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
