import Link from "next/link";
import { requirePlatformPermission } from "@/lib/auth/platform-admin";
import { getAdminDashboard } from "@/server/services/admin-dashboard";

export const instant = false;

export default async function AdminDashboardPage() {
  await requirePlatformPermission("dashboard:read");
  const data = await getAdminDashboard();

  const cards = [
    { label: "Users", value: data.totals.users, href: "/admin/users" },
    { label: "Organizations", value: data.totals.organizations, href: "/admin/organizations" },
    { label: "Active subscriptions", value: data.totals.activeSubscriptions, href: "/admin/organizations" },
    { label: "Contacts", value: data.totals.contacts, href: "/admin/compliance" },
    { label: "Campaigns", value: data.totals.campaigns, href: "/admin/infrastructure" },
    { label: "Emails sent", value: data.totals.emailsSent, href: "/admin/infrastructure" },
    { label: "Emails sent today", value: data.totals.emailsSentToday, href: "/admin/infrastructure" },
    { label: "Failed jobs", value: data.queueHealth.failedJobs, href: "/admin/infrastructure" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Platform overview</h1>
        <p className="mt-1 text-sm text-slate-500">
          Cross-tenant metrics, queue health, and recent activity.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-300"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{card.label}</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">
              {card.value.toLocaleString()}
            </p>
          </Link>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Queue status</h2>
          <p className="mt-1 text-sm text-slate-500">
            {data.queueHealth.available ? "Queues reachable" : "Queues unavailable"} · waiting{" "}
            {data.queueHealth.waitingJobs} · active {data.queueHealth.activeJobs}
          </p>
          <ul className="mt-4 space-y-2 text-sm">
            {data.queueHealth.queues.map((queue) => (
              <li key={queue.name} className="flex justify-between gap-3 border-b border-slate-100 py-2">
                <span className="font-medium text-slate-800">{queue.name}</span>
                <span className="text-slate-500">
                  {queue.error
                    ? queue.error
                    : `w ${queue.waiting} / a ${queue.active} / f ${queue.failed}`}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">System & providers</h2>
          <ul className="mt-4 space-y-2 text-sm text-slate-700">
            <li>Database: {data.systemHealth.database.ok ? "healthy" : "down"}</li>
            <li>Redis: {data.systemHealth.redis.ok ? "healthy" : "down"}</li>
            <li>Storage: {data.systemHealth.storage.provider}</li>
            <li>Workers: {data.systemHealth.workers.ok ? "reachable" : "unreachable"}</li>
            <li>Stripe configured: {data.systemHealth.stripeConfigured ? "yes" : "no"}</li>
          </ul>
          <div className="mt-4 space-y-1 text-sm text-slate-600">
            {data.providers.map((provider) => (
              <p key={`${provider.type}-${provider.isActive}`}>
                {provider.type} · {provider.isActive ? "active" : "inactive"} · {provider.count}
              </p>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold text-slate-900">Platform activity</h2>
        <ul className="mt-4 divide-y divide-slate-100">
          {data.recentActivity.length === 0 ? (
            <li className="py-3 text-sm text-slate-500">No recent activity.</li>
          ) : (
            data.recentActivity.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                <div>
                  <p className="font-medium text-slate-900">{item.title}</p>
                  <p className="text-slate-500">
                    {item.organization?.name ?? "Platform"} · {item.type}
                    {item.description ? ` · ${item.description}` : ""}
                  </p>
                </div>
                <time className="shrink-0 text-xs text-slate-400">
                  {item.createdAt.toLocaleString()}
                </time>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
