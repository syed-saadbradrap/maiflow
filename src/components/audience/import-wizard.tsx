"use client";

import { useState, useTransition, useEffect, useRef } from "react";
import { Upload, ArrowRight, ArrowLeft, CheckCircle2, AlertCircle, Download } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import Link from "next/link";
import {
  uploadImportAction,
  analyzeImportAction,
  startImportAction,
  getImportAction,
} from "@/server/actions/audience";
import { CONTACT_IMPORT_FIELDS, consentStatuses } from "@/lib/validations/audience";

// ── Types ────────────────────────────────────────────────────────────────────

type TagOption = { id: string; name: string; color: string };
type ListOption = { id: string; name: string };

interface ImportWizardProps {
  lists: ListOption[];
  tags: TagOption[];
}

type StepId = "upload" | "mapping" | "analyze" | "options" | "confirm" | "progress" | "summary";

type ImportRecord = {
  id: string;
  filename: string;
  totalRows: number;
  status: string;
  processedRows: number | null;
  createdCount: number | null;
  updatedCount: number | null;
  skippedCount: number | null;
  errorCount: number | null;
  mapping: Record<string, string | null>;
  preview: { headers: string[]; rows: Record<string, string>[] } | null;
};

type Analysis = {
  totalRows: number;
  uniqueEmails: number;
  invalidCount: number;
  duplicateInFile: number;
  existingMatches: number;
  protectedMatches: number;
  invalidSamples: { row: number; email?: string; reason: string }[];
  duplicateSamples: { row: number; email?: string; reason: string }[];
};

type Options = {
  listId: string;
  tagIds: string[];
  source: string;
  consentStatus: string;
  consentSource: string;
  updateExisting: boolean;
  skipInvalid: boolean;
};

const DEFAULT_OPTIONS: Options = {
  listId: "",
  tagIds: [],
  source: "csv_import",
  consentStatus: "pending",
  consentSource: "csv_import",
  updateExisting: true,
  skipInvalid: true,
};

// ── Step indicator ────────────────────────────────────────────────────────────

const STEPS: { id: StepId; label: string }[] = [
  { id: "upload", label: "Upload" },
  { id: "mapping", label: "Mapping" },
  { id: "analyze", label: "Analyze" },
  { id: "options", label: "Options" },
  { id: "confirm", label: "Confirm" },
  { id: "progress", label: "Import" },
  { id: "summary", label: "Summary" },
];

function StepIndicator({ current }: { current: StepId }) {
  const currentIdx = STEPS.findIndex((s) => s.id === current);
  return (
    <div className="flex items-center gap-2">
      {STEPS.map((step, idx) => {
        const done = idx < currentIdx;
        const active = idx === currentIdx;
        return (
          <div key={step.id} className="flex items-center gap-2">
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                done
                  ? "bg-emerald-600 text-white"
                  : active
                  ? "bg-emerald-100 text-emerald-700 ring-2 ring-emerald-500/40"
                  : "bg-slate-100 text-slate-400"
              }`}
            >
              {done ? <CheckCircle2 className="h-4 w-4" /> : idx + 1}
            </div>
            <span
              className={`hidden text-xs sm:inline ${
                active ? "font-medium text-slate-900" : "text-slate-400"
              }`}
            >
              {step.label}
            </span>
            {idx < STEPS.length - 1 && <div className="w-4 border-t border-slate-200" />}
          </div>
        );
      })}
    </div>
  );
}

// ── Upload Step ───────────────────────────────────────────────────────────────

const IMPORT_ACCEPT =
  ".csv,.tsv,.txt,.xlsx,.xls,text/csv,text/tab-separated-values,text/plain,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function UploadStep({
  onUploaded,
}: {
  onUploaded: (record: ImportRecord) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  function uploadFile(file: File) {
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    startTransition(async () => {
      const result = await uploadImportAction(fd);
      if (result.ok) {
        onUploaded(result.data as ImportRecord);
      } else {
        setError(result.message ?? "Upload failed");
      }
    });
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    uploadFile(file);
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
          <Upload className="h-7 w-7 text-emerald-600" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">Upload your contacts file</h2>
        <p className="mt-1 text-sm text-slate-500">
          Maximum 10MB. First row must be a header row.
        </p>
      </div>

      <div
        className={`cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
          dragOver
            ? "border-emerald-400 bg-emerald-50/50"
            : "border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30"
        }`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) uploadFile(file);
        }}
        role="button"
        tabIndex={0}
      >
        <input
          ref={inputRef}
          type="file"
          accept={IMPORT_ACCEPT}
          className="hidden"
          onChange={handleFile}
          disabled={pending}
        />
        <p className="text-sm font-medium text-slate-700">
          {pending ? "Uploading…" : "Click to browse or drag a file here"}
        </p>
        <p className="mt-1 text-xs text-slate-400">Supported: .csv, .tsv, .txt, .xlsx, .xls</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {error}
        </div>
      )}
    </div>
  );
}

// ── Mapping Step ──────────────────────────────────────────────────────────────

function MappingStep({
  record,
  onNext,
  onBack,
}: {
  record: ImportRecord;
  onNext: (mapping: Record<string, string | null>) => void;
  onBack: () => void;
}) {
  const [mapping, setMapping] = useState<Record<string, string | null>>(record.mapping ?? {});
  const headers = record.preview?.headers ?? [];
  const previewRows = record.preview?.rows.slice(0, 5) ?? [];

  function setField(fieldKey: string, csvHeader: string | null) {
    setMapping((prev) => ({ ...prev, [fieldKey]: csvHeader }));
  }

  const emailMapped = !!mapping["email"];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Map columns</h2>
        <p className="mt-1 text-sm text-slate-500">
          Match each file column to a contact field. Only Email is required.
        </p>
      </div>

      {/* Preview */}
      {previewRows.length > 0 && (
        <div className="rounded-lg border border-slate-200 overflow-auto max-h-40">
          <table className="text-xs w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                {headers.map((h) => (
                  <th key={h} className="px-3 py-2 text-left font-semibold text-slate-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {previewRows.map((row, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-0">
                  {headers.map((h) => (
                    <td key={h} className="px-3 py-1.5 text-slate-700 max-w-[160px] truncate">{row[h] ?? ""}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Mapping grid */}
      <div className="grid gap-3 sm:grid-cols-2">
        {CONTACT_IMPORT_FIELDS.map((field) => (
          <div key={field.key} className="space-y-1">
            <Label className="text-xs">
              {field.label}
              {field.required && <span className="text-red-500 ml-0.5">*</span>}
            </Label>
            <Select
              value={mapping[field.key] ?? "_none"}
              onValueChange={(v) => setField(field.key, v === "_none" ? null : v)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="— not mapped —" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_none">— not mapped —</SelectItem>
                {headers.map((h) => (
                  <SelectItem key={h} value={h}>{h}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </div>

      <div className="flex justify-between">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <Button onClick={() => onNext(mapping)} disabled={!emailMapped}>
          Analyze <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// ── Analyze Step ──────────────────────────────────────────────────────────────

function AnalyzeStep({
  record,
  mapping,
  onNext,
  onBack,
}: {
  record: ImportRecord;
  mapping: Record<string, string | null>;
  onNext: (analysis: Analysis) => void;
  onBack: () => void;
}) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    startTransition(async () => {
      const result = await analyzeImportAction(record.id, mapping);
      if (cancelled) return;
      if (result.ok) {
        setAnalysis((result.data as { analysis: Analysis }).analysis);
      } else {
        setError(result.message ?? "Analysis failed");
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Analysis</h2>
        <p className="mt-1 text-sm text-slate-500">Review what will be imported.</p>
      </div>

      {pending && (
        <div className="text-center py-8 text-sm text-slate-500">Analyzing file…</div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 flex-shrink-0" /> {error}
        </div>
      )}

      {analysis && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: "Total rows", value: analysis.totalRows },
              { label: "Unique emails", value: analysis.uniqueEmails },
              { label: "Invalid", value: analysis.invalidCount, warn: analysis.invalidCount > 0 },
              { label: "Duplicates in file", value: analysis.duplicateInFile, warn: analysis.duplicateInFile > 0 },
              { label: "Existing contacts", value: analysis.existingMatches },
              { label: "Protected (skip)", value: analysis.protectedMatches, warn: analysis.protectedMatches > 0 },
            ].map(({ label, value, warn }) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">{label}</p>
                <p className={`text-xl font-semibold ${warn ? "text-amber-600" : "text-slate-900"}`}>
                  {value.toLocaleString()}
                </p>
              </div>
            ))}
          </div>

          {analysis.invalidSamples.length > 0 && (
            <details className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
              <summary className="cursor-pointer font-medium text-amber-800">
                {analysis.invalidCount} invalid row{analysis.invalidCount !== 1 ? "s" : ""} (showing first {analysis.invalidSamples.length})
              </summary>
              <ul className="mt-2 space-y-1">
                {analysis.invalidSamples.map((s, i) => (
                  <li key={i} className="text-amber-700">
                    Row {s.row}: {s.email} — {s.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      <div className="flex justify-between">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <Button onClick={() => analysis && onNext(analysis)} disabled={!analysis || pending}>
          Continue <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// ── Options Step ──────────────────────────────────────────────────────────────

function OptionsStep({
  options,
  onOptionsChange,
  lists,
  tags,
  onNext,
  onBack,
}: {
  options: Options;
  onOptionsChange: (patch: Partial<Options>) => void;
  lists: ListOption[];
  tags: TagOption[];
  onNext: () => void;
  onBack: () => void;
}) {
  function toggleTag(id: string) {
    const next = options.tagIds.includes(id)
      ? options.tagIds.filter((x) => x !== id)
      : [...options.tagIds, id];
    onOptionsChange({ tagIds: next });
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Import options</h2>
        <p className="mt-1 text-sm text-slate-500">Configure how contacts should be imported.</p>
      </div>

      <div className="space-y-4">
        {/* Destination list */}
        <div className="space-y-1.5">
          <Label>Add to list (optional)</Label>
          <Select
            value={options.listId || "_none"}
            onValueChange={(v) => onOptionsChange({ listId: v === "_none" ? "" : v })}
          >
            <SelectTrigger>
              <SelectValue placeholder="No list" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_none">No list</SelectItem>
              {lists.map((l) => (
                <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Tags */}
        {tags.length > 0 && (
          <div className="space-y-1.5">
            <Label>Apply tags</Label>
            <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto rounded-md border border-slate-200 p-2">
              {tags.map((tag) => (
                <label key={tag.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-slate-50">
                  <Checkbox
                    checked={options.tagIds.includes(tag.id)}
                    onCheckedChange={() => toggleTag(tag.id)}
                  />
                  <span className="h-2 w-2 rounded-full flex-shrink-0" style={{ backgroundColor: tag.color }} />
                  <span className="truncate">{tag.name}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          {/* Consent status */}
          <div className="space-y-1.5">
            <Label>Default consent status</Label>
            <Select
              value={options.consentStatus}
              onValueChange={(v) => onOptionsChange({ consentStatus: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {consentStatuses.map((s) => (
                  <SelectItem key={s} value={s}>{s.replaceAll("_", " ")}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Source */}
          <div className="space-y-1.5">
            <Label>Source</Label>
            <Input
              value={options.source}
              onChange={(e) => onOptionsChange({ source: e.target.value })}
              placeholder="csv_import"
            />
          </div>
        </div>

        {/* Toggles */}
        <div className="space-y-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <Checkbox
              checked={options.updateExisting}
              onCheckedChange={(v) => onOptionsChange({ updateExisting: !!v })}
            />
            <div>
              <p className="text-sm font-medium">Update existing contacts</p>
              <p className="text-xs text-slate-500">Merge fields for contacts already in the system.</p>
            </div>
          </label>
          <label className="flex items-center gap-3 cursor-pointer">
            <Checkbox
              checked={options.skipInvalid}
              onCheckedChange={(v) => onOptionsChange({ skipInvalid: !!v })}
            />
            <div>
              <p className="text-sm font-medium">Skip invalid rows</p>
              <p className="text-xs text-slate-500">Continue import even if some rows have errors.</p>
            </div>
          </label>
        </div>
      </div>

      <div className="flex justify-between">
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <Button onClick={onNext}>
          Continue <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// ── Confirm Step ──────────────────────────────────────────────────────────────

function ConfirmStep({
  record,
  analysis,
  options,
  lists,
  tags,
  onConfirm,
  onBack,
  pending,
}: {
  record: ImportRecord;
  analysis: Analysis;
  options: Options;
  lists: ListOption[];
  tags: TagOption[];
  onConfirm: () => void;
  onBack: () => void;
  pending: boolean;
}) {
  const destinationList = lists.find((l) => l.id === options.listId);
  const selectedTags = tags.filter((t) => options.tagIds.includes(t.id));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Confirm import</h2>
        <p className="mt-1 text-sm text-slate-500">Review and start the import.</p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 divide-y divide-slate-200">
        {[
          { label: "File", value: record.filename },
          { label: "Total rows", value: analysis.totalRows.toLocaleString() },
          { label: "New contacts", value: (analysis.uniqueEmails - analysis.existingMatches).toLocaleString() },
          { label: "To update", value: options.updateExisting ? analysis.existingMatches.toLocaleString() : "0 (skipped)" },
          { label: "Invalid / skipped", value: analysis.invalidCount.toLocaleString() },
          { label: "Destination list", value: destinationList?.name ?? "None" },
          { label: "Tags", value: selectedTags.map((t) => t.name).join(", ") || "None" },
          { label: "Consent status", value: options.consentStatus.replaceAll("_", " ") },
          { label: "Source", value: options.source || "csv_import" },
          { label: "Update existing", value: options.updateExisting ? "Yes" : "No" },
        ].map(({ label, value }) => (
          <div key={label} className="flex justify-between px-4 py-2.5 text-sm">
            <span className="text-slate-500">{label}</span>
            <span className="font-medium text-slate-900">{value}</span>
          </div>
        ))}
      </div>

      <div className="flex justify-between">
        <Button variant="outline" onClick={onBack} disabled={pending}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <Button onClick={onConfirm} disabled={pending}>
          {pending ? "Starting…" : "Start import"}
        </Button>
      </div>
    </div>
  );
}

// ── Progress Step ─────────────────────────────────────────────────────────────

function ProgressStep({ importId }: { importId: string }) {
  const [record, setRecord] = useState<ImportRecord | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    async function poll() {
      const result = await getImportAction(importId);
      if (result.ok) {
        setRecord(result.data as ImportRecord);
        if (["completed", "failed"].includes((result.data as ImportRecord).status)) {
          if (intervalRef.current) clearInterval(intervalRef.current);
        }
      }
    }
    poll();
    intervalRef.current = setInterval(poll, 1500);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [importId]);

  const percent =
    record && record.totalRows && record.processedRows != null
      ? Math.round((record.processedRows / record.totalRows) * 100)
      : 0;

  return (
    <div className="space-y-6 text-center">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Importing…</h2>
        <p className="mt-1 text-sm text-slate-500">
          {record
            ? `${(record.processedRows ?? 0).toLocaleString()} / ${(record.totalRows ?? 0).toLocaleString()} rows processed`
            : "Starting…"}
        </p>
      </div>
      <Progress value={percent} className="h-3" />
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Created", value: record?.createdCount ?? 0, color: "text-emerald-700" },
          { label: "Updated", value: record?.updatedCount ?? 0, color: "text-sky-700" },
          { label: "Skipped", value: record?.skippedCount ?? 0, color: "text-amber-700" },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">{label}</p>
            <p className={`text-xl font-semibold ${color}`}>{(value ?? 0).toLocaleString()}</p>
          </div>
        ))}
      </div>
      {record?.status === "failed" && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Import failed. Please try again.
        </div>
      )}
    </div>
  );
}

// ── Summary Step ──────────────────────────────────────────────────────────────

function SummaryStep({ importId, record }: { importId: string; record: ImportRecord | null }) {
  const r = record;
  return (
    <div className="space-y-6 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
        <CheckCircle2 className="h-8 w-8 text-emerald-600" />
      </div>
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Import complete</h2>
        <p className="mt-1 text-sm text-slate-500">Your contacts have been imported.</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Created", value: r?.createdCount ?? 0, color: "text-emerald-700" },
          { label: "Updated", value: r?.updatedCount ?? 0, color: "text-sky-700" },
          { label: "Errors", value: r?.errorCount ?? 0, color: (r?.errorCount ?? 0) > 0 ? "text-amber-700" : "text-slate-400" },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs text-slate-500">{label}</p>
            <p className={`text-xl font-semibold ${color}`}>{(value ?? 0).toLocaleString()}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        {(r?.errorCount ?? 0) > 0 && (
          <Button variant="outline" asChild>
            <a href={`/api/imports/${importId}/errors`} download="import-errors.csv">
              <Download className="h-4 w-4" />
              Download error report
            </a>
          </Button>
        )}
        <Button asChild>
          <Link href="/contacts">View contacts</Link>
        </Button>
      </div>
    </div>
  );
}

// ── Main Wizard ───────────────────────────────────────────────────────────────

export function ImportWizard({ lists, tags }: ImportWizardProps) {
  const [step, setStep] = useState<StepId>("upload");
  const [importRecord, setImportRecord] = useState<ImportRecord | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null>>({});
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [options, setOptions] = useState<Options>(DEFAULT_OPTIONS);
  const [pending, startTransition] = useTransition();
  const [finalRecord, setFinalRecord] = useState<ImportRecord | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function mergeOptions(patch: Partial<Options>) {
    setOptions((prev) => ({ ...prev, ...patch }));
  }

  function handleUploaded(record: ImportRecord) {
    setImportRecord(record);
    setMapping(record.mapping ?? {});
    setStep("mapping");
  }

  function handleMappingNext(m: Record<string, string | null>) {
    setMapping(m);
    setStep("analyze");
  }

  function handleAnalysisNext(a: Analysis) {
    setAnalysis(a);
    setStep("options");
  }

  function handleConfirm() {
    if (!importRecord) return;
    startTransition(async () => {
      const result = await startImportAction(importRecord.id, mapping, {
        listId: options.listId || null,
        tagIds: options.tagIds,
        source: options.source || "csv_import",
        consentStatus: options.consentStatus,
        consentSource: options.consentSource || "csv_import",
        updateExisting: options.updateExisting,
        skipInvalid: options.skipInvalid,
      });
      if (result.ok) {
        setStep("progress");
        // Poll until done, then switch to summary
        intervalRef.current = setInterval(async () => {
          const r = await getImportAction(importRecord.id);
          if (r.ok) {
            const rec = r.data as ImportRecord;
            setFinalRecord(rec);
            if (["completed", "failed"].includes(rec.status)) {
              if (intervalRef.current) clearInterval(intervalRef.current);
              if (rec.status === "completed") {
                toast.success("Import completed!");
              } else {
                toast.error("Import failed");
              }
              setStep("summary");
            }
          }
        }, 1500);
      } else {
        toast.error(result.message ?? "Failed to start import");
      }
    });
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <StepIndicator current={step} />

      <div className="rounded-xl border border-slate-200 bg-white p-8">
        {step === "upload" && <UploadStep onUploaded={handleUploaded} />}
        {step === "mapping" && importRecord && (
          <MappingStep
            record={importRecord}
            onNext={handleMappingNext}
            onBack={() => setStep("upload")}
          />
        )}
        {step === "analyze" && importRecord && (
          <AnalyzeStep
            record={importRecord}
            mapping={mapping}
            onNext={handleAnalysisNext}
            onBack={() => setStep("mapping")}
          />
        )}
        {step === "options" && (
          <OptionsStep
            options={options}
            onOptionsChange={mergeOptions}
            lists={lists}
            tags={tags}
            onNext={() => setStep("confirm")}
            onBack={() => setStep("analyze")}
          />
        )}
        {step === "confirm" && importRecord && analysis && (
          <ConfirmStep
            record={importRecord}
            analysis={analysis}
            options={options}
            lists={lists}
            tags={tags}
            onConfirm={handleConfirm}
            onBack={() => setStep("options")}
            pending={pending}
          />
        )}
        {step === "progress" && importRecord && (
          <ProgressStep importId={importRecord.id} />
        )}
        {step === "summary" && importRecord && (
          <SummaryStep importId={importRecord.id} record={finalRecord} />
        )}
      </div>
    </div>
  );
}
