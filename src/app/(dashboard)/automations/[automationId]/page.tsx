import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { getAutomation, getAutomationAnalytics } from "@/server/services/automations";
import { AutomationDetail } from "@/components/automations/automation-detail";

export const instant = false;

async function AutomationDetailContent({ automationId }: { automationId: string }) {
  const workspace = await requireWorkspace();

  let automation;
  try {
    automation = await getAutomation(workspace.organizationId, automationId);
  } catch {
    notFound();
  }

  const analytics = await getAutomationAnalytics(workspace.organizationId, automationId);

  return (
    <AutomationDetail
      automation={{
        id: automation.id,
        name: automation.name,
        description: automation.description,
        status: automation.status,
        triggerType: automation.triggerType,
        version: automation.version,
        timezone: automation.timezone,
      }}
      analytics={analytics}
      enrollments={automation.enrollments.map((enrollment) => ({
        id: enrollment.id,
        status: enrollment.status,
        triggerType: enrollment.triggerType,
        enrolledAt: enrollment.enrolledAt.toISOString(),
        emailsSent: enrollment.emailsSent,
        contact: enrollment.contact,
      }))}
    />
  );
}

export default async function AutomationPage({
  params,
}: {
  params: Promise<{ automationId: string }>;
}) {
  const { automationId } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <AutomationDetailContent automationId={automationId} />
    </Suspense>
  );
}
