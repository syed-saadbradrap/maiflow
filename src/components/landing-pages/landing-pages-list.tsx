"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils/format";
import { createEmptyLandingDocument, slugify } from "@/lib/landing-pages/document";
import {
  createLandingPageAction,
  deleteLandingPageAction,
  publishLandingPageAction,
  unpublishLandingPageAction,
} from "@/server/actions/landing-pages";

export type LandingPageListItem = {
  id: string;
  name: string;
  slug: string;
  status: string;
  updatedAt: string;
  orgSlug: string;
};

export function LandingPagesList({ pages }: { pages: LandingPageListItem[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(pages);
  const [pending, startTransition] = useTransition();

  function createBlank() {
    startTransition(async () => {
      const name = `Untitled page ${new Date().toLocaleString()}`;
      const result = await createLandingPageAction({
        name,
        slug: slugify(name),
        pageJson: createEmptyLandingDocument(),
        seoTitle: name,
        metaDescription: "Join our list",
        ogImage: "",
        signupFormId: null,
      });
      if (!result.ok) {
        toast.error(result.message ?? "Could not create page");
        return;
      }
      router.push(`/landing-pages/${result.data.id}/edit`);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Landing Pages</h1>
          <p className="mt-1 text-sm text-slate-500">
            Publish conversion pages with signup forms, SEO metadata, and mobile layouts.
          </p>
        </div>
        <Button disabled={pending} onClick={createBlank}>
          <Plus className="mr-2 h-4 w-4" />
          New page
        </Button>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80 text-xs uppercase tracking-wide text-slate-400">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Slug</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Updated</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-slate-50 last:border-0">
                <td className="px-4 py-3">
                  <Link
                    href={`/landing-pages/${row.id}/edit`}
                    className="font-medium text-slate-900 hover:text-emerald-700"
                  >
                    {row.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-slate-600">{row.slug}</td>
                <td className="px-4 py-3">
                  <Badge variant={row.status === "published" ? "default" : "secondary"}>{row.status}</Badge>
                </td>
                <td className="px-4 py-3 text-slate-600">{formatDateTime(row.updatedAt)}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    {row.status === "published" ? (
                      <Button variant="ghost" size="sm" asChild>
                        <Link href={`/p/${row.orgSlug}/${row.slug}`} target="_blank">
                          View
                        </Link>
                      </Button>
                    ) : null}
                    {row.status === "published" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await unpublishLandingPageAction(row.id);
                            if (!result.ok) toast.error(result.message ?? "Unpublish failed");
                            else {
                              toast.success("Unpublished");
                              setRows((prev) =>
                                prev.map((item) =>
                                  item.id === row.id ? { ...item, status: "draft" } : item,
                                ),
                              );
                            }
                          })
                        }
                      >
                        Unpublish
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await publishLandingPageAction(row.id);
                            if (!result.ok) toast.error(result.message ?? "Publish failed");
                            else {
                              toast.success("Published");
                              setRows((prev) =>
                                prev.map((item) =>
                                  item.id === row.id ? { ...item, status: "published" } : item,
                                ),
                              );
                            }
                          })
                        }
                      >
                        Publish
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={pending || row.status === "published"}
                      onClick={() => {
                        if (!window.confirm("Delete this landing page?")) return;
                        startTransition(async () => {
                          const result = await deleteLandingPageAction(row.id);
                          if (!result.ok) toast.error(result.message ?? "Delete failed");
                          else {
                            setRows((prev) => prev.filter((item) => item.id !== row.id));
                            toast.success("Deleted");
                          }
                        });
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {rows.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-slate-500">No landing pages yet.</div>
        ) : null}
      </section>
    </div>
  );
}
