"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Eye, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/utils/format";
import {
  createBlankTemplateAction,
  createFromStarterAction,
  deleteTemplateAction,
  duplicateTemplateAction,
} from "@/server/actions/templates";

export type TemplateListItem = {
  id: string;
  name: string;
  description: string | null;
  category: string;
  subject: string | null;
  isSystem: boolean;
  updatedAt: string;
  htmlContent: string;
};

const STARTERS = [
  { key: "newsletter", label: "Newsletter" },
  { key: "promotional", label: "Promotional" },
  { key: "welcome", label: "Welcome" },
  { key: "announcement", label: "Announcement" },
  { key: "simple", label: "Simple text" },
];

export function TemplateGallery({ templates }: { templates: TemplateListItem[] }) {
  const router = useRouter();
  const [rows, setRows] = useState(templates);
  const [preview, setPreview] = useState<TemplateListItem | null>(null);
  const [pending, startTransition] = useTransition();

  function createBlank() {
    startTransition(async () => {
      const result = await createBlankTemplateAction();
      if (!result.ok) {
        toast.error(result.message ?? "Could not create template");
        return;
      }
      router.push(`/email-templates/${result.data.id}/edit`);
    });
  }

  function createStarter(key: string) {
    startTransition(async () => {
      const result = await createFromStarterAction(key);
      if (!result.ok) {
        toast.error(result.message ?? "Could not create from starter");
        return;
      }
      router.push(`/email-templates/${result.data.id}/edit`);
    });
  }

  function duplicate(id: string) {
    startTransition(async () => {
      const result = await duplicateTemplateAction(id);
      if (!result.ok) {
        toast.error(result.message ?? "Could not duplicate");
        return;
      }
      toast.success("Template duplicated");
      router.push(`/email-templates/${result.data.id}/edit`);
    });
  }

  function remove(id: string) {
    if (!window.confirm("Delete this template?")) return;
    startTransition(async () => {
      const result = await deleteTemplateAction(id);
      if (!result.ok) {
        toast.error(result.message ?? "Could not delete");
        return;
      }
      setRows((prev) => prev.filter((row) => row.id !== id));
      toast.success("Template deleted");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Email templates</h1>
          <p className="mt-1 text-sm text-slate-500">
            Gallery of reusable designs for campaigns. Open the visual editor to customize.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/email-templates/import">
              <Upload className="mr-2 h-4 w-4" />
              Import templates
            </Link>
          </Button>
          <Button disabled={pending} onClick={createBlank}>
            <Plus className="mr-2 h-4 w-4" />
            Blank template
          </Button>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Start from a template</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {STARTERS.map((starter) => (
            <button
              key={starter.key}
              type="button"
              disabled={pending}
              onClick={() => createStarter(starter.key)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-5 text-left hover:border-emerald-300 hover:bg-emerald-50"
            >
              <div className="text-sm font-medium text-slate-900">{starter.label}</div>
              <div className="mt-1 text-xs text-slate-500">Create editable copy</div>
            </button>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80 text-xs uppercase tracking-wide text-slate-400">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Subject</th>
              <th className="px-4 py-3 font-medium">Updated</th>
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.map((template) => (
              <tr key={template.id} className="border-b border-slate-50 last:border-0">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{template.name}</div>
                  <div className="text-xs text-slate-500">{template.description}</div>
                </td>
                <td className="px-4 py-3">
                  <Badge variant="secondary">{template.category}</Badge>
                  {template.isSystem ? (
                    <Badge variant="outline" className="ml-2">
                      starter
                    </Badge>
                  ) : null}
                </td>
                <td className="max-w-[220px] truncate px-4 py-3 text-slate-600">
                  {template.subject || "—"}
                </td>
                <td className="px-4 py-3 text-slate-600">{formatDateTime(template.updatedAt)}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" onClick={() => setPreview(template)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" asChild>
                      <Link href={`/email-templates/${template.id}/edit`}>
                        <Pencil className="h-4 w-4" />
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={pending}
                      onClick={() => duplicate(template.id)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    {!template.isSystem ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={pending}
                        onClick={() => remove(template.id)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {rows.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-slate-500">
            No templates yet. Create a blank design or start from a gallery template.
          </div>
        ) : null}
      </section>

      <Dialog open={Boolean(preview)} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{preview?.name}</DialogTitle>
          </DialogHeader>
          {preview ? (
            <iframe
              title={preview.name}
              className="h-[70vh] w-full rounded border border-slate-200 bg-white"
              srcDoc={preview.htmlContent}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
