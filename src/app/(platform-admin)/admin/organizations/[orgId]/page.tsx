import Link from "next/link";
import { notFound } from "next/navigation";
import {
  hasPlatformPermission,
  requirePlatformPermission,
} from "@/lib/auth/platform-admin";
import { getOrganizationAdminDetail } from "@/server/services/admin-organizations";
import { NotFoundError } from "@/lib/errors";
import { OrgDetailActions } from "@/components/admin/org-detail-actions";

export const instant = false;

export default async function AdminOrganizationDetailPage({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const admin = await requirePlatformPermission("organizations:read");
  const { orgId } = await params;

  let detail;
  try {
    detail = await getOrganizationAdminDetail(orgId);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const { organization, usage } = detail;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{organization.name}</h1>
          <p className="text-sm text-slate-500">
            {organization.slug} · status {organization.status}
          </p>
        </div>
        {hasPlatformPermission(admin.platformRole, "organizations:write") ? (
          <OrgDetailActions
            organizationId={organization.id}
            status={organization.status}
          />
        ) : null}
      </div>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Subscription</h2>
          <p className="mt-2 text-sm text-slate-600">
            Plan {organization.billing?.plan ?? "n/a"} · status{" "}
            {organization.billing?.status ?? "n/a"} · payment{" "}
            {organization.billing?.paymentStatus ?? "n/a"}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Limits: {organization.billing?.contactLimit ?? 0} contacts ·{" "}
            {organization.billing?.emailLimit ?? 0} emails ·{" "}
            {organization.billing?.teamMemberLimit ?? 0} seats
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Usage</h2>
          <p className="mt-2 text-sm text-slate-600">
            {usage.contacts}/{usage.limits.contactLimit} contacts · {usage.emailsSent}/
            {usage.limits.emailLimit} emails · {usage.campaignsCreated}/
            {usage.limits.campaignLimit} campaigns · {usage.automationsActive}/
            {usage.limits.automationLimit} automations · {usage.teamMembers}/
            {usage.limits.teamMemberLimit} members
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Members</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {organization.members.map((member) => (
            <li key={member.id} className="flex justify-between gap-3 border-b border-slate-100 py-2">
              <Link
                href={`/admin/users/${member.user.id}`}
                className="text-emerald-700 hover:underline"
              >
                {member.user.name} ({member.user.email})
              </Link>
              <span className="text-slate-500">{member.role}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Campaigns</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {organization.campaigns.length === 0 ? (
            <li className="text-slate-500">No campaigns.</li>
          ) : (
            organization.campaigns.map((campaign) => (
              <li key={campaign.id} className="flex justify-between gap-3 border-b border-slate-100 py-2">
                <span>
                  {campaign.name} · {campaign.status}
                </span>
                <span className="text-slate-500">
                  sent {campaign.emailsSent} / failed {campaign.emailsFailed}
                </span>
              </li>
            ))
          )}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">Email providers</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {organization.emailProviders.map((provider) => (
            <li key={provider.id} className="border-b border-slate-100 py-2">
              {provider.name} · {provider.type} ·{" "}
              {provider.isActive ? "active" : "inactive"}
              {provider.lastError ? ` · error: ${provider.lastError}` : ""}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
