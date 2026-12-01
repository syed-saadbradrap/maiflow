import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { AcceptInvitationForm } from "@/components/auth/accept-invitation-form";
import { getSession } from "@/lib/auth/session";
import { getInvitationForAccept } from "@/server/services/team";

export const instant = false;

export default async function AcceptInvitationPage({
  searchParams,
}: {
  searchParams: Promise<{ invitationId?: string }>;
}) {
  const params = await searchParams;
  const invitationId = params.invitationId?.trim();
  const session = await getSession();

  if (!invitationId) {
    return (
      <AuthShell title="Accept invitation" subtitle="Missing invitation id">
        <p className="text-sm text-slate-600">Open the invite link from your email to continue.</p>
      </AuthShell>
    );
  }

  const invitation = await getInvitationForAccept(invitationId);
  if (!invitation) {
    return (
      <AuthShell title="Accept invitation" subtitle="Invitation not found">
        <p className="text-sm text-slate-600">This invitation may have been cancelled or already used.</p>
      </AuthShell>
    );
  }

  if (!session?.user) {
    const next = encodeURIComponent(`/accept-invitation?invitationId=${invitationId}`);
    return (
      <AuthShell title="Accept invitation" subtitle={invitation.organization.name}>
        <p className="mb-4 text-sm text-slate-600">
          Sign in as <span className="font-medium">{invitation.email}</span> (or create an account with that
          email) to join this workspace.
        </p>
        <div className="flex gap-3 text-sm">
          <Link className="text-emerald-700 hover:underline" href={`/login?next=${next}`}>
            Sign in
          </Link>
          <Link className="text-emerald-700 hover:underline" href={`/signup?next=${next}`}>
            Create account
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Accept invitation" subtitle={invitation.organization.name}>
      <AcceptInvitationForm
        invitationId={invitation.id}
        organizationName={invitation.organization.name}
        role={invitation.role}
        email={invitation.email}
        expired={invitation.expired}
        status={invitation.status}
      />
    </AuthShell>
  );
}
