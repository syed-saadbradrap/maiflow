import { requireWorkspacePermission } from "@/lib/auth/session";
import { TeamPanel } from "@/components/settings/team-panel";
import { getTeamOverview } from "@/server/services/team";

export const instant = false;

export default async function TeamSettingsPage() {
  const workspace = await requireWorkspacePermission("team:read");
  const overview = await getTeamOverview(workspace.organizationId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Team</h1>
        <p className="mt-1 text-sm text-slate-500">
          Invite teammates, manage roles, and track seat usage for this workspace.
        </p>
      </div>
      <TeamPanel
        currentUserId={workspace.session.user.id}
        currentRole={workspace.membership.role}
        usage={overview.usage}
        initialMembers={overview.members.map((member) => ({
          id: member.id,
          role: member.role,
          createdAt: member.createdAt.toISOString(),
          user: {
            id: member.user.id,
            name: member.user.name,
            email: member.user.email,
            emailVerified: member.user.emailVerified,
          },
        }))}
        initialInvitations={overview.invitations.map((invitation) => ({
          id: invitation.id,
          email: invitation.email,
          role: invitation.role,
          status: invitation.status,
          expiresAt: invitation.expiresAt.toISOString(),
          inviter: invitation.inviter,
        }))}
      />
    </div>
  );
}
