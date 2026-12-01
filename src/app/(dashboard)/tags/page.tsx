import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { listTags } from "@/server/services/tags";
import { TagsManager } from "@/components/audience/tags-manager";

export const instant = false;

async function TagsContent() {
  const workspace = await requireWorkspace();
  const tags = await listTags(workspace.organizationId);
  return (
    <TagsManager
      initialTags={tags.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color ?? "#16a34a",
        _count: { contacts: t._count.contacts },
      }))}
    />
  );
}

function TagsSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ))}
    </div>
  );
}

export default function TagsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Tags</h1>
        <p className="mt-1 text-sm text-slate-500">
          Tag contacts for easy filtering and segmentation.
        </p>
      </div>
      <Suspense fallback={<TagsSkeleton />}>
        <TagsContent />
      </Suspense>
    </div>
  );
}
