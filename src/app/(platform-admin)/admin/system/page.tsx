import { requirePlatformPermission } from "@/lib/auth/platform-admin";
import {
  getSystemHealth,
  listPlatformActivity,
  listPlatformAuditLogs,
} from "@/server/services/admin-system";

export const instant = false;

export default async function AdminSystemPage() {
  await requirePlatformPermission("system:read");
  const [health, audit, activity] = await Promise.all([
    getSystemHealth(),
    listPlatformAuditLogs({ pageSize: 50 }),
    listPlatformActivity({ limit: 30 }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">System</h1>
        <p className="mt-1 text-sm text-slate-500">
          Health checks, worker/queue status, audit logs, and background activity.
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[
          ["Database", health.database.ok, `${health.database.latencyMs}ms`],
          ["Redis", health.redis.ok, health.redis.urlHost],
          ["Storage", health.storage.ok, health.storage.provider],
          ["Workers", health.workers.ok, health.workers.note],
        ].map(([label, ok, detail]) => (
          <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
            <p className={`mt-2 text-lg font-semibold ${ok ? "text-emerald-700" : "text-red-600"}`}>
              {ok ? "Healthy" : "Issue"}
            </p>
            <p className="mt-1 text-sm text-slate-500">{detail}</p>
          </div>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Queue summary</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {health.queues.queues.map((queue) => (
            <li key={queue.name} className="flex justify-between gap-3 border-b border-slate-100 py-2">
              <span>{queue.name}</span>
              <span className="text-slate-500">
                {queue.error ?? `w ${queue.waiting} / a ${queue.active} / f ${queue.failed}`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Audit logs</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {audit.items.map((row) => (
            <li key={row.id} className="border-b border-slate-100 py-2">
              <p className="font-medium text-slate-900">{row.action}</p>
              <p className="text-slate-500">
                {row.user?.email ?? "system"} · {row.organization?.name ?? "platform"} ·{" "}
                {row.resourceType ?? "n/a"} {row.resourceId ?? ""} ·{" "}
                {row.createdAt.toLocaleString()}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Background activity</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {activity.map((row) => (
            <li key={row.id} className="border-b border-slate-100 py-2">
              <p className="font-medium text-slate-900">{row.title}</p>
              <p className="text-slate-500">
                {row.organization.name} · {row.type} · {row.createdAt.toLocaleString()}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
