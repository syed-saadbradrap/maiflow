import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { listAutomations } from "@/server/services/automations";
import { AutomationsList } from "@/components/automations/automations-list";

export const instant = false;

async function AutomationsContent() {
  const workspace = await requireWorkspace();
  const automations = await listAutomations(workspace.organizationId);

  return (
    <AutomationsList
      automations={automations.map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        status: item.status,
        triggerType: item.triggerType,
        enrolledCount: item.enrolledCount,
        activeCount: item.activeCount,
        emailsSent: item.emailsSent,
        updatedAt: item.updatedAt.toISOString(),
      }))}
    />
  );
}

export default function AutomationsPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <AutomationsContent />
    </Suspense>
  );
}
