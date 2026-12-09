"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils/cn";
import { navItems } from "@/components/layout/nav-items";
import { Button } from "@/components/ui/button";

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const activeHref = useMemo(() => {
    let best: string | null = null;
    for (const item of navItems) {
      const matches =
        pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`));
      if (matches && (!best || item.href.length > best.length)) {
        best = item.href;
      }
    }
    return best;
  }, [pathname]);

  const grouped = useMemo(() => {
    const groups = new Map<string, typeof navItems>();
    for (const item of navItems) {
      const key = item.group ?? "General";
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, []);

  const content = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2 border-b border-slate-200/80 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
          M
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900">MailFlow</p>
          <p className="text-[11px] text-slate-500">Email marketing</p>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {grouped.map(([group, items]) => (
          <div key={group}>
            <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group}
            </p>
            <div className="space-y-0.5">
              {items.map((item) => {
                const active = item.href === activeHref;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.disabled ? "#" : item.href}
                    onClick={() => setOpen(false)}
                    aria-disabled={item.disabled}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-emerald-50 text-emerald-800"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                      item.disabled && "pointer-events-none opacity-50",
                    )}
                  >
                    <Icon className={cn("h-4 w-4", active ? "text-emerald-700" : "text-slate-400")} />
                    {item.title}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-slate-200/80 bg-white lg:block">
        {content}
      </aside>

      <div className="fixed left-3 top-3 z-40 lg:hidden">
        <Button variant="outline" size="icon" onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu className="h-4 w-4" />
        </Button>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            className="absolute inset-0 bg-slate-950/40"
            aria-label="Close menu overlay"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl">
            <div className="absolute right-3 top-3">
              <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close menu">
                <X className="h-4 w-4" />
              </Button>
            </div>
            {content}
          </div>
        </div>
      ) : null}
    </>
  );
}
