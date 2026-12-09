import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireWorkspace } from "@/lib/auth/session";
import { listLists } from "@/server/services/lists";
import { listTags } from "@/server/services/tags";
import { ImportWizard } from "@/components/audience/import-wizard";
import { Button } from "@/components/ui/button";

export const instant = false;

async function ImportWizardContent() {
  const workspace = await requireWorkspace();
  const [lists, tags] = await Promise.all([
    listLists(workspace.organizationId),
    listTags(workspace.organizationId),
  ]);

  return (
    <ImportWizard
      lists={lists.map((l) => ({ id: l.id, name: l.name }))}
      tags={tags.map((t) => ({ id: t.id, name: t.name, color: t.color ?? "#16a34a" }))}
    />
  );
}

export default function ImportPage() {
  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 -ml-2 text-slate-500">
          <Link href="/contacts">
            <ArrowLeft className="h-4 w-4" />
            Back to contacts
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Import contacts</h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload CSV, Excel, or TSV to bulk-import contacts into your workspace.
        </p>
      </div>
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
        <ImportWizardContent />
      </Suspense>
    </div>
  );
}
