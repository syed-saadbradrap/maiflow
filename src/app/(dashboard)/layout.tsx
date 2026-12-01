import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { DashboardSkeleton } from "@/components/layout/dashboard-skeleton";
import { auth } from "@/lib/auth/auth";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

// Auth + tenant gating requires request-time data high in the tree.
export const instant = false;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AuthenticatedDashboardShell>{children}</AuthenticatedDashboardShell>
    </Suspense>
  );
}

async function AuthenticatedDashboardShell({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session?.user) {
    redirect("/login");
  }

  if (!session.user.emailVerified) {
    redirect("/verify-email");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { suspendedAt: true, platformRole: true },
  });
  if (dbUser?.suspendedAt) {
    redirect("/login?error=suspended");
  }

  const memberships = await prisma.member.findMany({
    where: { userId: session.user.id },
    include: { organization: true },
    orderBy: { createdAt: "asc" },
  });

  if (memberships.length === 0) {
    redirect("/signup");
  }

  const activeMemberships = memberships.filter(
    (membership) => membership.organization.status !== "suspended",
  );
  if (activeMemberships.length === 0) {
    redirect("/login?error=org_suspended");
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
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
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
        <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
