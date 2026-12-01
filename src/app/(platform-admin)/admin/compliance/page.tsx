import {
  hasPlatformPermission,
  requirePlatformPermission,
} from "@/lib/auth/platform-admin";
import {
  getComplianceOverview,
  listAbuseReports,
  listBounceRecords,
  listComplaintRecords,
  listConsentHistory,
  listSuppressionRecords,
  listUnsubscribeRecords,
} from "@/server/services/admin-compliance";
import { CompliancePanel } from "@/components/admin/compliance-panel";

export const instant = false;

export default async function AdminCompliancePage() {
  const admin = await requirePlatformPermission("compliance:read");
  const [
    overview,
    suppressions,
    unsubscribes,
    bounces,
    complaints,
    consent,
    abuseReports,
  ] = await Promise.all([
    getComplianceOverview(),
    listSuppressionRecords({ pageSize: 25 }),
    listUnsubscribeRecords({ pageSize: 25 }),
    listBounceRecords({ pageSize: 25 }),
    listComplaintRecords({ pageSize: 25 }),
    listConsentHistory({ pageSize: 25 }),
    listAbuseReports({ pageSize: 25 }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Compliance</h1>
        <p className="mt-1 text-sm text-slate-500">
          Suppressions, unsubscribes, bounces, complaints, consent history, and abuse reports.
        </p>
      </div>
      <CompliancePanel
        canWrite={hasPlatformPermission(admin.platformRole, "compliance:write")}
        overview={overview}
        suppressions={suppressions.items.map((row) => ({
          id: row.id,
          email: row.email,
          status: row.status,
          organization: row.organization,
        }))}
        unsubscribes={unsubscribes.items.map((row) => ({
          id: row.id,
          email: row.email,
          unsubscribedAt: row.unsubscribedAt?.toISOString() ?? null,
          organization: row.organization,
        }))}
        bounces={bounces.items.map((row) => ({
          id: row.id,
          type: row.type,
          createdAt: row.createdAt.toISOString(),
          contactId: row.contactId,
          organization: row.organization,
        }))}
        complaints={complaints.items.map((row) => ({
          id: row.id,
          createdAt: row.createdAt.toISOString(),
          contactId: row.contactId,
          organization: row.organization,
        }))}
        consent={consent.items.map((row) => ({
          id: row.id,
          status: row.status,
          source: row.source,
          createdAt: row.createdAt.toISOString(),
          contact: row.contact,
          organization: row.organization,
        }))}
        abuseReports={abuseReports.items.map((row) => ({
          id: row.id,
          subject: row.subject,
          status: row.status,
          details: row.details,
          organization: row.organization,
        }))}
      />
    </div>
  );
}
