import { Suspense } from "react";
import { requireWorkspace } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { listLandingPages } from "@/server/services/landing-pages";
import { LandingPagesList } from "@/components/landing-pages/landing-pages-list";

export const instant = false;

async function LandingPagesContent() {
  const workspace = await requireWorkspace();
  const [pages, organization] = await Promise.all([
    listLandingPages(workspace.organizationId),
    prisma.organization.findUniqueOrThrow({ where: { id: workspace.organizationId } }),
  ]);

  return (
    <LandingPagesList
      pages={pages.map((page) => ({
        id: page.id,
        name: page.name,
        slug: page.slug,
        status: page.status,
        updatedAt: page.updatedAt.toISOString(),
        orgSlug: organization.slug,
      }))}
    />
  );
}

export default function LandingPagesPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white" />}>
      <LandingPagesContent />
    </Suspense>
  );
}
