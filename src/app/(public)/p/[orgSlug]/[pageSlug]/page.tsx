import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedLandingPage } from "@/server/services/landing-pages";
import { isLandingPageDocument, createEmptyLandingDocument } from "@/lib/landing-pages/document";
import { LandingPageView } from "@/lib/landing-pages/render";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ orgSlug: string; pageSlug: string }>;
}): Promise<Metadata> {
  const { orgSlug, pageSlug } = await params;
  try {
    const { page } = await getPublishedLandingPage(orgSlug, pageSlug);
    return {
      title: page.seoTitle || page.name,
      description: page.metaDescription || undefined,
      openGraph: {
        title: page.seoTitle || page.name,
        description: page.metaDescription || undefined,
        images: page.ogImage ? [page.ogImage] : undefined,
      },
    };
  } catch {
    return { title: "Page not found" };
  }
}

export default async function PublicLandingPage({
  params,
}: {
  params: Promise<{ orgSlug: string; pageSlug: string }>;
}) {
  const { orgSlug, pageSlug } = await params;
  let data;
  try {
    data = await getPublishedLandingPage(orgSlug, pageSlug);
  } catch {
    notFound();
  }

  const document = isLandingPageDocument(data.page.pageJson)
    ? data.page.pageJson
    : createEmptyLandingDocument();

  return (
    <LandingPageView
      document={document}
      formDocument={data.formDocument}
      formId={data.formId}
    />
  );
}
