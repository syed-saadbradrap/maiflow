import { headers } from "next/headers";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { assertWithinTeamMemberLimit } from "@/server/services/entitlements";
import { writeAuditLog } from "@/server/audit";
import { getUsageSnapshot } from "@/server/services/usage";
import { normalizeWorkspaceRole, type WorkspaceRole } from "@/lib/auth/workspace-rbac";

function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
}

export async function getTeamOverview(organizationId: string) {
  const [members, invitations, usage] = await Promise.all([
    prisma.member.findMany({
      where: { organizationId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            emailVerified: true,
            image: true,
            createdAt: true,
          },
        },
      },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    }),
    prisma.invitation.findMany({
      where: { organizationId, status: "pending" },
      include: {
        inviter: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    getUsageSnapshot(organizationId),
  ]);

  return {
    members: members.map((member) => ({
      id: member.id,
      role: normalizeWorkspaceRole(member.role),
      createdAt: member.createdAt,
      user: member.user,
    })),
    invitations: invitations.map((invitation) => ({
      id: invitation.id,
      email: invitation.email,
      role: normalizeWorkspaceRole(invitation.role),
      status: invitation.status,
      expiresAt: invitation.expiresAt,
      createdAt: invitation.createdAt,
      inviter: invitation.inviter,
    })),
    usage: {
      teamMembers: usage.teamMembers,
      teamMemberLimit: usage.limits.teamMemberLimit,
      pendingInvitations: invitations.length,
    },
    inviteUrlBase: `${appUrl()}/accept-invitation`,
  };
}

export async function inviteTeamMember(params: {
  organizationId: string;
  actorUserId: string;
  actorRole: string;
  email: string;
  role: Exclude<WorkspaceRole, "owner">;
}) {
  const email = params.email.trim().toLowerCase();
  if (!email.includes("@")) throw new ValidationError("Valid email is required");

  const role = params.role;
  if (role === "admin" && normalizeWorkspaceRole(params.actorRole) !== "owner") {
    throw new ForbiddenError("Only owners can invite admins");
  }

  const existingMember = await prisma.member.findFirst({
    where: {
      organizationId: params.organizationId,
      user: { email },
    },
  });
  if (existingMember) {
    throw new ValidationError("User is already a member of this workspace");
  }

  const pending = await prisma.invitation.findFirst({
    where: {
      organizationId: params.organizationId,
      email,
      status: "pending",
    },
  });
  if (pending) {
    throw new ValidationError("An invitation is already pending for this email");
  }

  await assertWithinTeamMemberLimit(params.organizationId);

  const invitation = await auth.api.createInvitation({
    headers: await headers(),
    body: {
      email,
      role,
      organizationId: params.organizationId,
    },
  });

  await writeAuditLog({
    action: "invitation.created",
    organizationId: params.organizationId,
    userId: params.actorUserId,
    resourceType: "invitation",
    resourceId: invitation.id,
    metadata: { email, role },
  });

  return invitation;
}

export async function cancelTeamInvitation(params: {
  organizationId: string;
  actorUserId: string;
  invitationId: string;
}) {
  const invitation = await prisma.invitation.findFirst({
    where: {
      id: params.invitationId,
      organizationId: params.organizationId,
    },
  });
  if (!invitation) throw new NotFoundError("Invitation not found");
  if (invitation.status !== "pending") {
    throw new ValidationError("Only pending invitations can be cancelled");
  }

  await auth.api.cancelInvitation({
    headers: await headers(),
    body: { invitationId: invitation.id },
  });

  await writeAuditLog({
    action: "invitation.canceled",
    organizationId: params.organizationId,
    userId: params.actorUserId,
    resourceType: "invitation",
    resourceId: invitation.id,
    metadata: { email: invitation.email, role: invitation.role },
  });

  return { ok: true as const };
}

export async function acceptTeamInvitation(params: {
  invitationId: string;
  userId: string;
}) {
  const invitation = await prisma.invitation.findUnique({
    where: { id: params.invitationId },
  });
  if (!invitation || invitation.status !== "pending") {
    throw new ValidationError("Invitation is invalid or no longer pending");
  }
  if (invitation.expiresAt.getTime() < Date.now()) {
    throw new ValidationError("Invitation has expired");
  }

  await assertWithinTeamMemberLimit(invitation.organizationId);

  const result = await auth.api.acceptInvitation({
    headers: await headers(),
    body: { invitationId: params.invitationId },
  });

  await writeAuditLog({
    action: "invitation.accepted",
    organizationId: invitation.organizationId,
    userId: params.userId,
    resourceType: "invitation",
    resourceId: invitation.id,
    metadata: { email: invitation.email, role: invitation.role },
  });
  await writeAuditLog({
    action: "member.joined",
    organizationId: invitation.organizationId,
    userId: params.userId,
    resourceType: "member",
    metadata: { role: invitation.role, via: "invitation" },
  });

  return result;
}

export async function updateTeamMemberRole(params: {
  organizationId: string;
  actorUserId: string;
  actorRole: string;
  memberId: string;
  role: WorkspaceRole;
}) {
  const member = await prisma.member.findFirst({
    where: { id: params.memberId, organizationId: params.organizationId },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!member) throw new NotFoundError("Member not found");

  const actorRole = normalizeWorkspaceRole(params.actorRole);
  const nextRole = params.role;
  const currentRole = normalizeWorkspaceRole(member.role);

  const isSelf = member.userId === params.actorUserId;
  if (isSelf && nextRole === "owner" && currentRole !== "owner") {
    throw new ForbiddenError("You cannot promote yourself to owner");
  }
  if (nextRole === "owner" && actorRole !== "owner") {
    throw new ForbiddenError("Only owners can assign the owner role");
  }
  if (!isSelf && currentRole === "owner" && actorRole !== "owner") {
    throw new ForbiddenError("Only owners can change another owner's role");
  }
  if (!isSelf && currentRole === "admin" && nextRole !== "admin" && actorRole !== "owner") {
    throw new ForbiddenError("Only owners can demote admins");
  }

  if (currentRole === "owner" && nextRole !== "owner") {
    const ownerCount = await prisma.member.count({
      where: { organizationId: params.organizationId, role: "owner" },
    });
    if (ownerCount <= 1) {
      throw new ValidationError("Workspaces must keep at least one owner");
    }
  }

  const updated = await prisma.member.update({
    where: { id: member.id },
    data: { role: nextRole },
  });

  await writeAuditLog({
    action: "member.role_changed",
    organizationId: params.organizationId,
    userId: params.actorUserId,
    resourceType: "member",
    resourceId: member.id,
    metadata: {
      targetUserId: member.userId,
      email: member.user.email,
      from: currentRole,
      to: nextRole,
    },
  });

  return updated;
}

export async function removeTeamMember(params: {
  organizationId: string;
  actorUserId: string;
  actorRole: string;
  memberId: string;
}) {
  const member = await prisma.member.findFirst({
    where: { id: params.memberId, organizationId: params.organizationId },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!member) throw new NotFoundError("Member not found");
  if (member.userId === params.actorUserId) {
    throw new ForbiddenError("You cannot remove yourself from the workspace");
  }

  const actorRole = normalizeWorkspaceRole(params.actorRole);
  const targetRole = normalizeWorkspaceRole(member.role);
  if (targetRole === "owner" && actorRole !== "owner") {
    throw new ForbiddenError("Only owners can remove owners");
  }
  if (targetRole === "admin" && actorRole !== "owner") {
    throw new ForbiddenError("Only owners can remove admins");
  }
  if (targetRole === "owner") {
    const ownerCount = await prisma.member.count({
      where: { organizationId: params.organizationId, role: "owner" },
    });
    if (ownerCount <= 1) {
      throw new ValidationError("Workspaces must keep at least one owner");
    }
  }

  await prisma.member.delete({ where: { id: member.id } });

  await writeAuditLog({
    action: "member.removed",
    organizationId: params.organizationId,
    userId: params.actorUserId,
    resourceType: "member",
    resourceId: member.id,
    metadata: { targetUserId: member.userId, email: member.user.email, role: targetRole },
  });

  return { ok: true as const };
}

export async function getInvitationForAccept(invitationId: string) {
  const invitation = await prisma.invitation.findUnique({
    where: { id: invitationId },
    include: {
      organization: { select: { id: true, name: true, slug: true } },
      inviter: { select: { name: true, email: true } },
    },
  });
  if (!invitation) return null;
  return {
    id: invitation.id,
    email: invitation.email,
    role: normalizeWorkspaceRole(invitation.role),
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    expired: invitation.expiresAt.getTime() < Date.now(),
    organization: invitation.organization,
    inviter: invitation.inviter,
  };
}
