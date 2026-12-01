import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { listLists } from "@/server/services/lists";
import { ListsManager } from "@/components/audience/lists-manager";

export const instant = false;

async function ListsContent() {
  const workspace = await requireWorkspace();
  const lists = await listLists(workspace.organizationId);
  return (
    <ListsManager
      initialLists={lists.map((l) => ({
        id: l.id,
        name: l.name,
        description: l.description,
        _count: { members: l._count.members },
      }))}
    />
  );
}

function ListsSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ))}
    </div>
  );
}

export default function ListsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Lists</h1>
        <p className="mt-1 text-sm text-slate-500">
          Organize contacts into curated lists for targeted campaigns.
        </p>
      </div>
      <Suspense fallback={<ListsSkeleton />}>
        <ListsContent />
      </Suspense>
    </div>
  );
}
