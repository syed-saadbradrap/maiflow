import { requirePlatformPermission } from "@/lib/auth/platform-admin";
import { getDomainVerificationGuide } from "@/server/services/admin-infrastructure";

export const instant = false;

export default async function AdminDomainsPage() {
  await requirePlatformPermission("infrastructure:read");
  const guide = await getDomainVerificationGuide();

  const sections = [guide.spf, guide.dkim, guide.dmarc, guide.senderVerification];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Domain verification</h1>
        <p className="mt-1 text-sm text-slate-500">
          SPF, DKIM, DMARC, and sender verification setup for production deliverability.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {sections.map((section) => (
          <section key={section.title} className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">{section.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{section.purpose}</p>
            {"example" in section && typeof section.example === "string" ? (
              <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 px-3 py-2 text-xs text-emerald-200">
                {section.example}
              </pre>
            ) : null}
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
              {section.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Provider verification statuses</h2>
        <p className="mt-1 text-sm text-slate-500">
          Live ESP domain APIs are not called from the platform panel with tenant secrets. Status
          below reflects connectivity tests and configuration guidance.
        </p>
        <ul className="mt-4 space-y-3 text-sm">
          {guide.providerStatuses.length === 0 ? (
            <li className="text-slate-500">No active providers configured.</li>
          ) : (
            guide.providerStatuses.map((row) => (
              <li key={row.id} className="rounded-lg border border-slate-200 px-4 py-3">
                <p className="font-medium text-slate-900">
                  {row.organization.name} · {row.name} ({row.type}) · {row.status}
                </p>
                <p className="mt-1 text-slate-600">{row.detail}</p>
                <p className="mt-1 text-xs text-slate-400">
                  API supported here: {row.apiSupported ? "yes" : "no"} · last tested{" "}
                  {row.lastTestedAt ? row.lastTestedAt.toLocaleString() : "never"}
                </p>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
