"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Building2,
  CreditCard,
  Globe2,
  LayoutDashboard,
  Mail,
  Scale,
  Server,
  Shield,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

const items = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/organizations", label: "Organizations", icon: Building2 },
  { href: "/admin/plans", label: "Plans", icon: CreditCard },
  { href: "/admin/infrastructure", label: "Infrastructure", icon: Mail },
  { href: "/admin/domains", label: "Domains", icon: Globe2 },
  { href: "/admin/compliance", label: "Compliance", icon: Scale },
  { href: "/admin/system", label: "System", icon: Server },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-950 text-slate-100">
      <div className="flex h-16 items-center gap-2 border-b border-slate-800 px-5">
        <Shield className="h-5 w-5 text-emerald-400" />
        <div>
          <p className="text-sm font-semibold tracking-wide">MailFlow Admin</p>
          <p className="text-[11px] text-slate-400">Platform control plane</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {items.map((item) => {
          const active =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition",
                active
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white",
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-800 p-4 text-xs text-slate-500">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-slate-300 hover:text-white">
          <Activity className="h-3.5 w-3.5" />
          Back to workspace
        </Link>
      </div>
    </aside>
  );
}
