import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { getLandingPage } from "@/server/services/landing-pages";
import { listSignupForms } from "@/server/services/signup-forms";
import { LandingPageBuilder } from "@/components/landing-pages/landing-page-builder";

export const instant = false;

async function EditContent({ pageId }: { pageId: string }) {
  const workspace = await requireWorkspace();
  let page;
  try {
    page = await getLandingPage(workspace.organizationId, pageId);
  } catch {
    notFound();
  }

  const [forms, organization] = await Promise.all([
    listSignupForms(workspace.organizationId),
    prisma.organization.findUniqueOrThrow({ where: { id: workspace.organizationId } }),
  ]);

  return (
    <LandingPageBuilder
      pageId={page.id}
      name={page.name}
      slug={page.slug}
      status={page.status}
      seoTitle={page.seoTitle}
      metaDescription={page.metaDescription}
      ogImage={page.ogImage}
      signupFormId={page.signupFormId}
      initialDocument={page.pageJson}
      orgSlug={organization.slug}
      forms={forms.map((form) => ({
        id: form.id,
        name: form.name,
        status: form.status,
        formJson: form.formJson,
      }))}
    />
  );
}

export default async function LandingPageEditPage({
  params,
}: {
  params: Promise<{ pageId: string }>;
}) {
  const { pageId } = await params;
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <EditContent pageId={pageId} />
    </Suspense>
  );
}
