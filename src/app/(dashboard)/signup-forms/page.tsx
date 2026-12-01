import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { listSignupForms } from "@/server/services/signup-forms";
import { SignupFormsList } from "@/components/signup-forms/signup-forms-list";

export const instant = false;

async function SignupFormsContent() {
  const workspace = await requireWorkspace();
  const forms = await listSignupForms(workspace.organizationId);
  return (
    <SignupFormsList
      forms={forms.map((form) => ({
        id: form.id,
        name: form.name,
        status: form.status,
        formType: form.formType,
        submissionCount: form.submissionCount,
        updatedAt: form.updatedAt.toISOString(),
      }))}
    />
  );
}

export default function SignupFormsPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <SignupFormsContent />
    </Suspense>
  );
}
