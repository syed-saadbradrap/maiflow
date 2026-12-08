import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { auth } from "@/lib/auth/auth";
import {
  getCurrentUserFlags,
  getSession,
  listActiveMemberships,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

/**
 * Sidebar is sync; topbar and page content stream independently so navigations
 * do not wait on chrome + page queries in one waterfall.
 * Cookie auth is enforced in `src/proxy.ts`.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<TopbarFallback />}>
          <DashboardTopbar />
        </Suspense>
        <main className="flex-1 px-4 py-6 lg:px-8">
          <Suspense fallback={<PageContentFallback />}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}

function TopbarFallback() {
  return (
    <div className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
      <div className="h-8 w-40 animate-pulse rounded bg-slate-100" />
      <div className="h-8 w-8 animate-pulse rounded-full bg-slate-100" />
    </div>
  );
}

function PageContentFallback() {
  return (
    <div className="space-y-4">
      <div className="h-8 w-48 animate-pulse rounded bg-slate-100" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
    </div>
  );
}

async function DashboardTopbar() {
  const session = await getSession();
  if (!session?.user) {
    redirect("/login");
  }
  if (!session.user.emailVerified) {
    redirect("/verify-email");
  }

  const [dbUser, activeMemberships] = await Promise.all([
    getCurrentUserFlags(session.user.id),
    listActiveMemberships(session.user.id),
  ]);

  if (dbUser?.suspendedAt) {
    redirect("/login?error=suspended");
  }

  if (activeMemberships.length === 0) {
    const membershipCount = await prisma.member.count({
      where: { userId: session.user.id },
    });
    redirect(membershipCount > 0 ? "/login?error=org_suspended" : "/signup");
  }

  let activeOrganizationId = session.session.activeOrganizationId;
  if (
    !activeOrganizationId ||
    !activeMemberships.some((m) => m.organizationId === activeOrganizationId)
  ) {
    activeOrganizationId = activeMemberships[0].organizationId;
    await auth.api.setActiveOrganization({
      headers: await headers(),
      body: { organizationId: activeOrganizationId },
    });
  }

  const workspaces = activeMemberships.map((membership) => ({
    id: membership.organization.id,
    name: membership.organization.name,
    slug: membership.organization.slug,
    role: membership.role,
  }));

  return (
    <Topbar
      user={{
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
        platformRole: dbUser?.platformRole ?? "none",
      }}
      workspaces={workspaces}
      activeOrganizationId={activeOrganizationId}
    />
  );
}
