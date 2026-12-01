"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession, requireWorkspacePermission } from "@/lib/auth/session";
import { AppError, toErrorResponse } from "@/lib/errors";
import {
  acceptTeamInvitation,
  cancelTeamInvitation,
  getInvitationForAccept,
  getTeamOverview,
  inviteTeamMember,
  removeTeamMember,
  updateTeamMemberRole,
} from "@/server/services/team";

function actionError(error: unknown) {
  if (error instanceof AppError) {
    return { ok: false as const, ...toErrorResponse(error).error };
  }
  console.error(error);
  return { ok: false as const, message: "Unexpected error", code: "INTERNAL_ERROR" };
}

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["admin", "member"]).default("member"),
});

const roleSchema = z.object({
  memberId: z.string().min(1),
  role: z.enum(["owner", "admin", "member"]),
});

export async function getTeamOverviewAction() {
  try {
    const workspace = await requireWorkspacePermission("team:read");
    const data = await getTeamOverview(workspace.organizationId);
    return { ok: true as const, data, role: workspace.membership.role };
  } catch (error) {
    return actionError(error);
  }
}

export async function inviteTeamMemberAction(raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("team:manage");
    const input = inviteSchema.parse(raw);
    const invitation = await inviteTeamMember({
      organizationId: workspace.organizationId,
      actorUserId: workspace.session.user.id,
      actorRole: workspace.membership.role,
      email: input.email,
      role: input.role,
    });
    revalidatePath("/settings/team");
    revalidatePath("/settings/audit");
    return { ok: true as const, invitation };
  } catch (error) {
    return actionError(error);
  }
}

export async function cancelTeamInvitationAction(invitationId: string) {
  try {
    const workspace = await requireWorkspacePermission("team:manage");
    await cancelTeamInvitation({
      organizationId: workspace.organizationId,
      actorUserId: workspace.session.user.id,
      invitationId,
    });
    revalidatePath("/settings/team");
    revalidatePath("/settings/audit");
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateTeamMemberRoleAction(raw: unknown) {
  try {
    const workspace = await requireWorkspacePermission("team:manage");
    const input = roleSchema.parse(raw);
    const member = await updateTeamMemberRole({
      organizationId: workspace.organizationId,
      actorUserId: workspace.session.user.id,
      actorRole: workspace.membership.role,
      memberId: input.memberId,
      role: input.role,
    });
    revalidatePath("/settings/team");
    revalidatePath("/settings/audit");
    return { ok: true as const, member };
  } catch (error) {
    return actionError(error);
  }
}

export async function removeTeamMemberAction(memberId: string) {
  try {
    const workspace = await requireWorkspacePermission("team:manage");
    await removeTeamMember({
      organizationId: workspace.organizationId,
      actorUserId: workspace.session.user.id,
      actorRole: workspace.membership.role,
      memberId,
    });
    revalidatePath("/settings/team");
    revalidatePath("/settings/audit");
    return { ok: true as const };
  } catch (error) {
    return actionError(error);
  }
}

export async function getInvitationPreviewAction(invitationId: string) {
  try {
    const invitation = await getInvitationForAccept(invitationId);
    if (!invitation) {
      return { ok: false as const, message: "Invitation not found", code: "NOT_FOUND" };
    }
    return { ok: true as const, invitation };
  } catch (error) {
    return actionError(error);
  }
}

export async function acceptTeamInvitationAction(invitationId: string) {
  try {
    const session = await requireSession();
    const result = await acceptTeamInvitation({
      invitationId,
      userId: session.user.id,
    });
    revalidatePath("/dashboard");
    revalidatePath("/settings/team");
    return { ok: true as const, result };
  } catch (error) {
    return actionError(error);
  }
}
