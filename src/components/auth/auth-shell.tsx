import Link from "next/link";

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top_left,_#ecfdf5,_transparent_42%),radial-gradient(circle_at_bottom_right,_#f0fdf4,_#ffffff_55%)]">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-4 py-10 lg:flex-row lg:items-center lg:gap-16 lg:px-8">
        <div className="mb-10 max-w-md lg:mb-0">
          <Link href="/" className="inline-flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white">
              M
            </span>
            <span className="text-lg font-semibold tracking-tight text-slate-900">MailFlow</span>
          </Link>
          <h1 className="mt-8 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Professional email marketing for growing teams
          </h1>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            Multi-tenant workspaces, campaigns, audience tools, and analytics — built for production.
          </p>
        </div>

        <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white/90 p-6 shadow-xl shadow-emerald-950/5 backdrop-blur sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
