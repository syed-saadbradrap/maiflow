import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { getAutomation } from "@/server/services/automations";
import { WorkflowBuilder } from "@/components/automations/workflow-builder";

export const instant = false;

async function AutomationEditContent({ automationId }: { automationId: string }) {
  const workspace = await requireWorkspace();

  let automation;
  try {
    automation = await getAutomation(workspace.organizationId, automationId);
  } catch {
    notFound();
  }

  return (
    <WorkflowBuilder
      automationId={automation.id}
      name={automation.name}
      description={automation.description}
      status={automation.status}
      initialWorkflow={automation.workflowJson}
      timezone={automation.timezone}
      allowReentry={automation.allowReentry}
      exitOnUnsubscribe={automation.exitOnUnsubscribe}
    />
  );
}

export default async function AutomationEditPage({
  params,
}: {
  params: Promise<{ automationId: string }>;
}) {
  const { automationId } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <AutomationEditContent automationId={automationId} />
    </Suspense>
  );
}
