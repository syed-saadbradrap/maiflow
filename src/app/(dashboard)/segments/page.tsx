import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { listSegments } from "@/server/services/segments";
import { listTags } from "@/server/services/tags";
import { listLists } from "@/server/services/lists";
import { SegmentsManager } from "@/components/audience/segments-manager";
import type { SegmentRules } from "@/lib/validations/audience";

export const instant = false;

async function SegmentsContent() {
  const workspace = await requireWorkspace();
  const [segments, tags, lists] = await Promise.all([
    listSegments(workspace.organizationId, { withCounts: true }),
    listTags(workspace.organizationId),
    listLists(workspace.organizationId),
  ]);

  return (
    <SegmentsManager
      initialSegments={segments.map((seg) => ({
        id: seg.id,
        name: seg.name,
        description: seg.description,
        rules: seg.rules as SegmentRules,
        matchedCount: seg.matchedCount,
        createdAt: seg.createdAt.toISOString(),
      }))}
      tags={tags.map((tag) => ({ id: tag.id, name: tag.name }))}
      lists={lists.map((list) => ({ id: list.id, name: list.name }))}
    />
  );
}

function SegmentsSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ))}
    </div>
  );
}

export default function SegmentsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Segments</h1>
        <p className="mt-1 text-sm text-slate-500">
          Dynamically filter contacts with rule-based segments.
        </p>
      </div>
      <Suspense fallback={<SegmentsSkeleton />}>
        <SegmentsContent />
      </Suspense>
    </div>
  );
}
