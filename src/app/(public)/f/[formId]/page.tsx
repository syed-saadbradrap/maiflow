import { notFound } from "next/navigation";
import { getPublishedSignupForm } from "@/server/services/signup-forms";
import { isSignupFormDocument, createEmptyFormDocument } from "@/lib/signup-forms/document";
import { SignupFormPreview } from "@/lib/signup-forms/render";

export const instant = false;

export default async function PublicFormPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  const { formId } = await params;
  let form;
  try {
    form = await getPublishedSignupForm(formId);
  } catch {
    notFound();
  }

  const document = isSignupFormDocument(form.formJson)
    ? form.formJson
    : createEmptyFormDocument(form.formType);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-lg space-y-4">
        <h1 className="text-center text-2xl font-semibold text-slate-900">{form.name}</h1>
        <div className="flex justify-center">
          <SignupFormPreview document={document} formId={form.id} />
        </div>
      </div>
    </main>
  );
}
