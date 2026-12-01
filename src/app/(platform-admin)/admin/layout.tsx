import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { requirePlatformAdmin } from "@/lib/auth/platform-admin";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";

export const instant = false;

export default function PlatformAdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-100 p-8">Loading admin…</div>}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: React.ReactNode }) {
  let admin;
  try {
    admin = await requirePlatformAdmin("support");
  } catch (error) {
    if (error instanceof UnauthorizedError) redirect("/login?next=/admin");
    if (error instanceof ForbiddenError) redirect("/dashboard");
    throw error;
  }

  return (
    <div className="flex min-h-screen bg-slate-100">
      <AdminNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div>
            <p className="text-sm font-medium text-slate-900">Super admin panel</p>
            <p className="text-xs text-slate-500">
              Signed in as {admin.email} · role {admin.platformRole}
            </p>
          </div>
        </header>
        <main className="flex-1 px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
