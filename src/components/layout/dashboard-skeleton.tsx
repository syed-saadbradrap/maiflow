export function DashboardSkeleton() {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-64 border-r border-slate-200 bg-white lg:block">
        <div className="h-16 border-b border-slate-200 px-5">
          <div className="mt-5 h-8 w-32 animate-pulse rounded bg-slate-100" />
        </div>
        <div className="space-y-3 p-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="h-9 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
          <div className="h-8 w-40 animate-pulse rounded bg-slate-100" />
          <div className="h-8 w-8 animate-pulse rounded-full bg-slate-100" />
        </div>
        <div className="space-y-4 px-4 py-6 lg:px-8">
          <div className="h-8 w-48 animate-pulse rounded bg-slate-100" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
