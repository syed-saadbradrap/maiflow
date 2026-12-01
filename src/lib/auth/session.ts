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
 */
export async function requireWorkspace(): Promise<WorkspaceContext> {
  const session = await requireSession();
  const activeOrganizationId = session.session.activeOrganizationId;

  const currentUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { suspendedAt: true },
  });
  if (currentUser?.suspendedAt) {
    throw new ForbiddenError("Your account is suspended");
  }

  if (!activeOrganizationId) {
    const membership = await prisma.member.findFirst({
      where: {
        userId: session.user.id,
        organization: { status: { not: "suspended" } },
      },
      include: { organization: true },
      orderBy: { createdAt: "asc" },
    });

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

  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: {
        organizationId: activeOrganizationId,
        userId: session.user.id,
      },
    },
    include: { organization: true },
  });

  if (!membership) {
    throw new ForbiddenError("You are not a member of this workspace");
  }

  if (membership.organization.status === "suspended") {
    throw new ForbiddenError("This workspace is suspended");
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
}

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
