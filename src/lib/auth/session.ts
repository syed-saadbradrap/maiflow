import { headers } from "next/headers";
import { cache } from "react";
import { auth } from "@/lib/auth/auth";
import {
  hasWorkspacePermission,
  type WorkspacePermission,
} from "@/lib/auth/workspace-rbac";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";

export const getSession = cache(async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  return session;
});

export async function requireSession() {
  const session = await getSession();
  if (!session?.user) {
    throw new UnauthorizedError();
  }
  return session;
}

/** Cached once per request — shared by layout + pages. */
export const getCurrentUserFlags = cache(async (userId: string) => {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { suspendedAt: true, platformRole: true },
  });
});

/** Cached membership list for chrome / workspace switcher. */
export const listActiveMemberships = cache(async (userId: string) => {
  const memberships = await prisma.member.findMany({
    where: { userId },
    select: {
      id: true,
      role: true,
      organizationId: true,
      createdAt: true,
      organization: {
        select: {
          id: true,
          name: true,
          slug: true,
          logo: true,
          status: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return memberships.filter((membership) => membership.organization.status !== "suspended");
});

export type WorkspaceContext = {
  session: NonNullable<Awaited<ReturnType<typeof getSession>>>;
  organizationId: string;
  organization: {
    id: string;
    name: string;
    slug: string;
    logo: string | null;
  };
  membership: {
    id: string;
    role: string;
  };
};

/**
 * Resolves the active organization for the current session and verifies membership.
 * Tenant isolation starts here — never trust a client-supplied org id alone.
 * Wrapped in React.cache so layout + page share one resolution per request.
 */
export const requireWorkspace = cache(async (): Promise<WorkspaceContext> => {
  const session = await requireSession();
  const activeOrganizationId = session.session.activeOrganizationId;

  const currentUser = await getCurrentUserFlags(session.user.id);
  if (currentUser?.suspendedAt) {
    throw new ForbiddenError("Your account is suspended");
  }

  if (!activeOrganizationId) {
    const memberships = await listActiveMemberships(session.user.id);
    const membership = memberships[0];
    if (!membership) {
      throw new ForbiddenError("No workspace membership found");
    }

    await auth.api.setActiveOrganization({
      headers: await headers(),
      body: { organizationId: membership.organizationId },
    });

    return {
      session,
      organizationId: membership.organizationId,
      organization: {
        id: membership.organization.id,
        name: membership.organization.name,
        slug: membership.organization.slug,
        logo: membership.organization.logo,
      },
      membership: {
        id: membership.id,
        role: membership.role,
      },
    };
  }

  const memberships = await listActiveMemberships(session.user.id);
  const membership = memberships.find((row) => row.organizationId === activeOrganizationId);

  if (!membership) {
    // Active org missing from cached active list — fall back to a direct check (e.g. stale cookie).
    const direct = await prisma.member.findUnique({
      where: {
        organizationId_userId: {
          organizationId: activeOrganizationId,
          userId: session.user.id,
        },
      },
      select: {
        id: true,
        role: true,
        organizationId: true,
        organization: {
          select: { id: true, name: true, slug: true, logo: true, status: true },
        },
      },
    });
    if (!direct || direct.organization.status === "suspended") {
      throw new ForbiddenError("You are not a member of this workspace");
    }
    return {
      session,
      organizationId: direct.organizationId,
      organization: {
        id: direct.organization.id,
        name: direct.organization.name,
        slug: direct.organization.slug,
        logo: direct.organization.logo,
      },
      membership: { id: direct.id, role: direct.role },
    };
  }

  return {
    session,
    organizationId: membership.organizationId,
    organization: {
      id: membership.organization.id,
      name: membership.organization.name,
      slug: membership.organization.slug,
      logo: membership.organization.logo,
    },
    membership: {
      id: membership.id,
      role: membership.role,
    },
  };
});

export async function requireRole(roles: Array<"owner" | "admin" | "member">) {
  const workspace = await requireWorkspace();
  if (!roles.includes(workspace.membership.role as "owner" | "admin" | "member")) {
    throw new ForbiddenError("Insufficient role for this action");
  }
  return workspace;
}

export async function requireWorkspacePermission(permission: WorkspacePermission) {
  const workspace = await requireWorkspace();
  if (!hasWorkspacePermission(workspace.membership.role, permission)) {
    throw new ForbiddenError(`Missing permission: ${permission}`);
  }
  return workspace;
}
