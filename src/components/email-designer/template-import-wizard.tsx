"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileArchive, FileCode2, Upload, Eye } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { sanitizePreviewHtml } from "@/lib/security/html-sanitize";
import {
  confirmTemplateImportAction,
  previewTemplateImportAction,
} from "@/server/actions/templates";

type DraftRow = {
  key: string;
  name: string;
  subject: string | null;
  previewText: string | null;
  category: string;
  selected: boolean;
  html: string;
  sourceLabel: string;
  warnings: string[];
};

const CATEGORIES = [
  "custom",
  "newsletter",
  "promotional",
  "welcome",
  "announcement",
  "transactional",
  "simple",
] as const;

export function TemplateImportWizard() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [step, setStep] = useState<"upload" | "review" | "done">("upload");
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [result, setResult] = useState<{
    importedCount: number;
    created: Array<{ id: string; name: string }>;
    skipped: Array<{ key: string; reason: string }>;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const selectedCount = useMemo(() => drafts.filter((d) => d.selected).length, [drafts]);

  function onFilesPicked(list: FileList | null) {
    if (!list?.length) return;
    const next = Array.from(list);
    setFiles(next);
  }

  function runPreview() {
    if (files.length === 0) {
      toast.error("Choose HTML or ZIP files first");
      return;
    }
    const fd = new FormData();
    for (const file of files) fd.append("files", file);
    startTransition(async () => {
      const response = await previewTemplateImportAction(fd);
      if (!response.ok) {
        toast.error(response.message ?? "Could not read templates");
        return;
      }
      setDrafts(response.data.drafts);
      setStep("review");
      toast.success(
        `Found ${response.data.drafts.length} template${response.data.drafts.length === 1 ? "" : "s"}`,
      );
    });
  }

  function updateDraft(key: string, patch: Partial<DraftRow>) {
    setDrafts((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function runImport() {
    if (selectedCount === 0) {
      toast.error("Select at least one template");
      return;
    }
    const fd = new FormData();
    for (const file of files) fd.append("files", file);
    fd.set(
      "selections",
      JSON.stringify(
        drafts.map((row) => ({
          key: row.key,
          name: row.name,
          subject: row.subject,
          previewText: row.previewText,
          category: row.category,
          selected: row.selected,
        })),
      ),
    );
    startTransition(async () => {
      const response = await confirmTemplateImportAction(fd);
      if (!response.ok) {
        toast.error(response.message ?? "Import failed");
        return;
      }
      setResult(response.data);
      setStep("done");
      toast.success(`Imported ${response.data.importedCount} template(s)`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {step === "upload" && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Upload Mailchimp-style exports</h2>
          <p className="mt-1 text-sm text-slate-500">
            Upload one or many <strong>.html / .htm</strong> files, or a <strong>.zip</strong> that
            contains HTML plus images (typical Mailchimp export pack).
          </p>

          <div
            className="mt-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center hover:border-emerald-400 hover:bg-emerald-50/40"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              onFilesPicked(e.dataTransfer.files);
            }}
          >
            <Upload className="h-8 w-8 text-emerald-600" />
            <p className="mt-3 text-sm font-medium text-slate-900">Drop files here or click to browse</p>
            <p className="mt-1 text-xs text-slate-500">HTML up to 2MB each · ZIP up to 25MB · up to 40 files</p>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              accept=".html,.htm,.zip,text/html,application/zip"
              multiple
              onChange={(e) => onFilesPicked(e.target.files)}
            />
          </div>

          {files.length > 0 && (
            <ul className="mt-4 space-y-2">
              {files.map((file) => (
                <li
                  key={`${file.name}-${file.size}`}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700"
                >
                  {file.name.toLowerCase().endsWith(".zip") ? (
                    <FileArchive className="h-4 w-4 text-slate-500" />
                  ) : (
                    <FileCode2 className="h-4 w-4 text-slate-500" />
                  )}
                  <span className="truncate">{file.name}</span>
                  <span className="ml-auto text-xs text-slate-400">
                    {(file.size / 1024).toFixed(0)} KB
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <Button disabled={pending || files.length === 0} onClick={runPreview}>
              Continue
            </Button>
            <Button variant="outline" asChild>
              <Link href="/email-templates">Cancel</Link>
            </Button>
          </div>
        </div>
      )}

      {step === "review" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Review templates</h2>
              <p className="text-sm text-slate-500">
                {selectedCount} selected · rename or change category before importing
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" disabled={pending} onClick={() => setStep("upload")}>
                Back
              </Button>
              <Button disabled={pending || selectedCount === 0} onClick={runImport}>
                Import {selectedCount}
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            {drafts.map((draft) => (
              <div key={draft.key} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <Checkbox
                    checked={draft.selected}
                    onCheckedChange={(value) => updateDraft(draft.key, { selected: Boolean(value) })}
                    className="mt-2"
                  />
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Name</Label>
                        <Input
                          value={draft.name}
                          onChange={(e) => updateDraft(draft.key, { name: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Category</Label>
                        <Select
                          value={draft.category}
                          onValueChange={(value) => updateDraft(draft.key, { category: value })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {CATEGORIES.map((category) => (
                              <SelectItem key={category} value={category}>
                                {category}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Subject</Label>
                        <Input
                          value={draft.subject ?? ""}
                          onChange={(e) => updateDraft(draft.key, { subject: e.target.value })}
                          placeholder="Optional"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Source</Label>
                        <Input value={draft.sourceLabel} disabled />
                      </div>
                    </div>
                    {draft.warnings.length > 0 && (
                      <ul className="space-y-1 text-xs text-amber-700">
                        {draft.warnings.map((warning) => (
                          <li key={warning}>{warning}</li>
                        ))}
                      </ul>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewHtml(draft.html)}
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      Preview HTML
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {step === "done" && result && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Import complete</h2>
          <p className="mt-1 text-sm text-slate-500">
            Imported {result.importedCount} template{result.importedCount === 1 ? "" : "s"}.
            {result.skipped.length > 0 ? ` ${result.skipped.length} skipped.` : ""}
          </p>
          {result.created.length > 0 && (
            <ul className="mt-4 space-y-2">
              {result.created.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/email-templates/${row.id}/edit`}
                    className="text-sm font-medium text-emerald-700 hover:underline"
                  >
                    {row.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/email-templates">Back to templates</Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setFiles([]);
                setDrafts([]);
                setResult(null);
                setStep("upload");
              }}
            >
              Import more
            </Button>
          </div>
        </div>
      )}

      <Dialog open={Boolean(previewHtml)} onOpenChange={(open) => !open && setPreviewHtml(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Template preview</DialogTitle>
          </DialogHeader>
          <div className="max-h-[70vh] overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3">
            <iframe
              title="Template preview"
              className="min-h-[480px] w-full rounded-md bg-white"
              sandbox=""
              srcDoc={sanitizePreviewHtml(previewHtml ?? "")}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
