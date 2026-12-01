import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { getSignupForm } from "@/server/services/signup-forms";
import { SignupFormBuilder } from "@/components/signup-forms/signup-form-builder";

export const instant = false;

async function EditContent({ formId }: { formId: string }) {
  const workspace = await requireWorkspace();
  let form;
  try {
    form = await getSignupForm(workspace.organizationId, formId);
  } catch {
    notFound();
  }

  const [lists, tags] = await Promise.all([
    prisma.contactList.findMany({
      where: { organizationId: workspace.organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.tag.findMany({
      where: { organizationId: workspace.organizationId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <SignupFormBuilder
      formId={form.id}
      name={form.name}
      status={form.status}
      formType={form.formType}
      initialDocument={form.formJson}
      lists={lists}
      tags={tags}
    />
  );
}

export default async function SignupFormEditPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  const { formId } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <EditContent formId={formId} />
    </Suspense>
  );
}
