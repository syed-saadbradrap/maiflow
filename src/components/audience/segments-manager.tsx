"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Plus, Pencil, Trash2, PieChart, Eye, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  createSegmentAction,
  updateSegmentAction,
  deleteSegmentAction,
  previewSegmentAction,
  listSegmentsAction,
} from "@/server/actions/audience";
import type { SegmentRules } from "@/lib/validations/audience";
import { contactStatuses, consentStatuses } from "@/lib/validations/audience";
import { formatDate } from "@/lib/utils/format";
import { useLiveCollection } from "@/hooks/use-live-collection";

// ── Types ────────────────────────────────────────────────────────────────────

type TagOption = { id: string; name: string };
type ListOption = { id: string; name: string };

type SegmentRecord = {
  id: string;
  name: string;
  description: string | null;
  rules: SegmentRules;
  matchedCount: number;
  createdAt: string;
};

interface SegmentsManagerProps {
  initialSegments: SegmentRecord[];
  tags: TagOption[];
  lists: ListOption[];
}

// ── Rule Builder Types ────────────────────────────────────────────────────────

type ConditionLeaf = {
  field: string;
  op: string;
  value?: string | number | boolean | string[] | null;
};

type ConditionGroup = {
  operator: "and" | "or";
  conditions: Array<ConditionLeaf | ConditionGroup>;
};

type Condition = ConditionLeaf | ConditionGroup;

function isGroup(c: Condition): c is ConditionGroup {
  return "operator" in c && "conditions" in c;
}

// ── Field definitions ─────────────────────────────────────────────────────────

type FieldDef = {
  key: string;
  label: string;
  type: "string" | "status" | "consent" | "date" | "tag" | "list" | "engagement" | "boolean";
};

const FIELDS: FieldDef[] = [
  { key: "email", label: "Email", type: "string" },
  { key: "firstName", label: "First name", type: "string" },
  { key: "lastName", label: "Last name", type: "string" },
  { key: "company", label: "Company", type: "string" },
  { key: "phone", label: "Phone", type: "string" },
  { key: "address", label: "Address", type: "string" },
  { key: "source", label: "Source", type: "string" },
  { key: "status", label: "Status", type: "status" },
  { key: "consentStatus", label: "Consent status", type: "consent" },
  { key: "suppressed", label: "Suppressed", type: "boolean" },
  { key: "createdAt", label: "Created date", type: "date" },
  { key: "lastActivityAt", label: "Last activity", type: "date" },
  { key: "consentAt", label: "Consent date", type: "date" },
  { key: "birthday", label: "Birthday", type: "date" },
  { key: "tag", label: "Tag", type: "tag" },
  { key: "list", label: "List", type: "list" },
  { key: "engagement.opens", label: "Has opened", type: "engagement" },
  { key: "engagement.clicks", label: "Has clicked", type: "engagement" },
  { key: "engagement.unsubscribes", label: "Has unsubscribed", type: "engagement" },
];

type OpsMap = Record<string, { key: string; label: string }[]>;

const OPS: OpsMap = {
  string: [
    { key: "contains", label: "contains" },
    { key: "not_contains", label: "does not contain" },
    { key: "eq", label: "equals" },
    { key: "neq", label: "does not equal" },
    { key: "starts_with", label: "starts with" },
    { key: "ends_with", label: "ends with" },
    { key: "is_set", label: "is set" },
    { key: "is_not_set", label: "is not set" },
  ],
  status: [
    { key: "eq", label: "is" },
    { key: "neq", label: "is not" },
  ],
  consent: [
    { key: "eq", label: "is" },
    { key: "neq", label: "is not" },
  ],
  boolean: [
    { key: "eq", label: "is" },
  ],
  date: [
    { key: "gt", label: "after" },
    { key: "gte", label: "on or after" },
    { key: "lt", label: "before" },
    { key: "lte", label: "on or before" },
    { key: "is_set", label: "is set" },
    { key: "is_not_set", label: "is not set" },
  ],
  tag: [
    { key: "in", label: "includes" },
    { key: "not_in", label: "does not include" },
    { key: "is_set", label: "has any tag" },
    { key: "is_not_set", label: "has no tags" },
  ],
  list: [
    { key: "in", label: "is in" },
    { key: "not_in", label: "is not in" },
    { key: "is_set", label: "is in any list" },
    { key: "is_not_set", label: "is not in any list" },
  ],
  engagement: [
    { key: "is_set", label: "yes" },
    { key: "is_not_set", label: "no" },
  ],
};

function getFieldDef(key: string): FieldDef {
  return FIELDS.find((f) => f.key === key) ?? { key, label: key, type: "string" };
}

function defaultLeaf(): ConditionLeaf {
  return { field: "email", op: "contains", value: "" };
}

function defaultGroup(): ConditionGroup {
  return { operator: "and", conditions: [defaultLeaf()] };
}

// ── Value input for a condition ───────────────────────────────────────────────

function ValueInput({
  fieldDef,
  op,
  value,
  onChange,
  tags,
  lists,
}: {
  fieldDef: FieldDef;
  op: string;
  value: ConditionLeaf["value"];
  onChange: (v: ConditionLeaf["value"]) => void;
  tags: TagOption[];
  lists: ListOption[];
}) {
  if (op === "is_set" || op === "is_not_set") return null;

  if (fieldDef.type === "status") {
    return (
      <Select value={(value as string) ?? ""} onValueChange={onChange}>
        <SelectTrigger className="h-8 text-xs w-36">
          <SelectValue placeholder="select…" />
        </SelectTrigger>
        <SelectContent>
          {contactStatuses.map((s) => (
            <SelectItem key={s} value={s}>{s.replaceAll("_", " ")}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (fieldDef.type === "consent") {
    return (
      <Select value={(value as string) ?? ""} onValueChange={onChange}>
        <SelectTrigger className="h-8 text-xs w-36">
          <SelectValue placeholder="select…" />
        </SelectTrigger>
        <SelectContent>
          {consentStatuses.map((s) => (
            <SelectItem key={s} value={s}>{s.replaceAll("_", " ")}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (fieldDef.type === "boolean") {
    return (
      <Select value={(value as string) ?? "true"} onValueChange={onChange}>
        <SelectTrigger className="h-8 text-xs w-24">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="true">Yes</SelectItem>
          <SelectItem value="false">No</SelectItem>
        </SelectContent>
      </Select>
    );
  }

  if (fieldDef.type === "tag") {
    const selected = Array.isArray(value) ? value : value ? [value as string] : [];
    return (
      <Select
        value={selected[0] ?? ""}
        onValueChange={(v) => onChange(v ? [v] : [])}
      >
        <SelectTrigger className="h-8 text-xs w-40">
          <SelectValue placeholder="select tag…" />
        </SelectTrigger>
        <SelectContent>
          {tags.map((t) => (
            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (fieldDef.type === "list") {
    const selected = Array.isArray(value) ? value : value ? [value as string] : [];
    return (
      <Select
        value={selected[0] ?? ""}
        onValueChange={(v) => onChange(v ? [v] : [])}
      >
        <SelectTrigger className="h-8 text-xs w-40">
          <SelectValue placeholder="select list…" />
        </SelectTrigger>
        <SelectContent>
          {lists.map((l) => (
            <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (fieldDef.type === "date") {
    return (
      <Input
        type="date"
        value={(value as string) ?? ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 text-xs w-36"
      />
    );
  }

  // Default: string
  return (
    <Input
      value={(value as string) ?? ""}
      onChange={(e) => onChange(e.target.value)}
      placeholder="value…"
      className="h-8 text-xs flex-1 min-w-[120px]"
    />
  );
}

// ── Single Condition Row ──────────────────────────────────────────────────────

function ConditionRow({
  condition,
  onChange,
  onRemove,
  tags,
  lists,
  depth,
}: {
  condition: Condition;
  onChange: (c: Condition) => void;
  onRemove: () => void;
  tags: TagOption[];
  lists: ListOption[];
  depth: number;
}) {
  if (isGroup(condition)) {
    return (
      <NestedGroup
        group={condition}
        onChange={onChange}
        onRemove={onRemove}
        tags={tags}
        lists={lists}
        depth={depth}
      />
    );
  }

  const leaf = condition as ConditionLeaf;
  const fieldDef = getFieldDef(leaf.field);
  const opsForField = OPS[fieldDef.type] ?? OPS.string;
  const currentOp = leaf.op;

  function setField(f: string) {
    const def = getFieldDef(f);
    const ops = OPS[def.type] ?? OPS.string;
    onChange({ field: f, op: ops[0].key, value: "" });
  }

  function setOp(op: string) {
    onChange({ ...leaf, op, value: op === "is_set" || op === "is_not_set" ? undefined : leaf.value });
  }

  function setValue(v: ConditionLeaf["value"]) {
    onChange({ ...leaf, value: v });
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
      {/* Field selector */}
      <Select value={leaf.field} onValueChange={setField}>
        <SelectTrigger className="h-8 text-xs w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FIELDS.map((f) => (
            <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Op selector */}
      <Select value={currentOp} onValueChange={setOp}>
        <SelectTrigger className="h-8 text-xs w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {opsForField.map((op) => (
            <SelectItem key={op.key} value={op.key}>{op.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Value input */}
      <ValueInput
        fieldDef={fieldDef}
        op={currentOp}
        value={leaf.value}
        onChange={setValue}
        tags={tags}
        lists={lists}
      />

      <button
        type="button"
        onClick={onRemove}
        className="ml-auto text-slate-400 hover:text-red-500"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

// ── Nested Group ──────────────────────────────────────────────────────────────

function NestedGroup({
  group,
  onChange,
  onRemove,
  tags,
  lists,
  depth,
}: {
  group: ConditionGroup;
  onChange: (c: Condition) => void;
  onRemove: () => void;
  tags: TagOption[];
  lists: ListOption[];
  depth: number;
}) {
  function setOperator(op: "and" | "or") {
    onChange({ ...group, operator: op });
  }

  function updateCondition(idx: number, c: Condition) {
    const next = [...group.conditions];
    next[idx] = c;
    onChange({ ...group, conditions: next });
  }

  function removeCondition(idx: number) {
    const next = group.conditions.filter((_, i) => i !== idx);
    if (next.length === 0) {
      onRemove();
      return;
    }
    onChange({ ...group, conditions: next });
  }

  function addCondition() {
    onChange({ ...group, conditions: [...group.conditions, defaultLeaf()] });
  }

  return (
    <div className="rounded-lg border-2 border-dashed border-slate-200 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500">Match</span>
        <Select value={group.operator} onValueChange={(v) => setOperator(v as "and" | "or")}>
          <SelectTrigger className="h-7 w-20 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="and">ALL</SelectItem>
            <SelectItem value="or">ANY</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-slate-500">conditions in this group</span>
        <button type="button" onClick={onRemove} className="ml-auto text-slate-400 hover:text-red-500">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {group.conditions.map((c, idx) => (
        <ConditionRow
          key={idx}
          condition={c}
          onChange={(updated) => updateCondition(idx, updated)}
          onRemove={() => removeCondition(idx)}
          tags={tags}
          lists={lists}
          depth={depth + 1}
        />
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={addCondition}
        className="h-7 text-xs text-slate-500"
      >
        <Plus className="h-3 w-3" /> Add condition
      </Button>
    </div>
  );
}

// ── Rule Builder ──────────────────────────────────────────────────────────────

function RuleBuilder({
  rules,
  onChange,
  tags,
  lists,
}: {
  rules: SegmentRules;
  onChange: (r: SegmentRules) => void;
  tags: TagOption[];
  lists: ListOption[];
}) {
  function setOperator(op: "and" | "or") {
    onChange({ ...rules, operator: op });
  }

  function updateCondition(idx: number, c: Condition) {
    const next = [...rules.conditions];
    next[idx] = c;
    onChange({ ...rules, conditions: next });
  }

  function removeCondition(idx: number) {
    const next = rules.conditions.filter((_, i) => i !== idx);
    if (next.length === 0) return; // keep at least one
    onChange({ ...rules, conditions: next });
  }

  function addCondition() {
    onChange({ ...rules, conditions: [...rules.conditions, defaultLeaf()] });
  }

  function addGroup() {
    onChange({ ...rules, conditions: [...rules.conditions, defaultGroup()] });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-sm text-slate-600">Match</span>
        <Select value={rules.operator} onValueChange={(v) => setOperator(v as "and" | "or")}>
          <SelectTrigger className="h-8 w-24 text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="and">ALL</SelectItem>
            <SelectItem value="or">ANY</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-sm text-slate-600">of the following conditions:</span>
      </div>

      <div className="space-y-2">
        {(rules.conditions as Condition[]).map((c, idx) => (
          <ConditionRow
            key={idx}
            condition={c}
            onChange={(updated) => updateCondition(idx, updated)}
            onRemove={() => removeCondition(idx)}
            tags={tags}
            lists={lists}
            depth={0}
          />
        ))}
      </div>

      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addCondition}>
          <Plus className="h-3.5 w-3.5" /> Add condition
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={addGroup}>
          <Plus className="h-3.5 w-3.5" /> Add group
        </Button>
      </div>
    </div>
  );
}

// ── Preview Panel ─────────────────────────────────────────────────────────────

type PreviewContact = { id: string; email: string; firstName: string | null; lastName: string | null; status: string };

function PreviewPanel({
  onPreview,
  previewCount,
  previewSample,
  previewLoading,
}: {
  rules?: SegmentRules;
  onPreview: () => void;
  previewCount: number | null;
  previewSample: PreviewContact[];
  previewLoading: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-700">Preview</span>
        <Button variant="outline" size="sm" onClick={onPreview} disabled={previewLoading}>
          <Eye className="h-3.5 w-3.5" />
          {previewLoading ? "Loading…" : "Run preview"}
        </Button>
      </div>
      {previewCount !== null && (
        <div>
          <p className="text-2xl font-semibold text-slate-900">{previewCount.toLocaleString()}</p>
          <p className="text-xs text-slate-500">matched contacts</p>
          {previewSample.length > 0 && (
            <ul className="mt-2 space-y-1">
              {previewSample.map((c) => (
                <li key={c.id} className="text-xs text-slate-600 truncate">
                  {[c.firstName, c.lastName].filter(Boolean).join(" ") || c.email}
                  {" · "}
                  <span className="text-slate-400">{c.email}</span>
                </li>
              ))}
              {previewCount > previewSample.length && (
                <li className="text-xs text-slate-400">…and {(previewCount - previewSample.length).toLocaleString()} more</li>
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// ── Segment Form Dialog ───────────────────────────────────────────────────────

function SegmentFormDialog({
  open,
  onClose,
  segment,
  onSaved,
  tags,
  lists,
}: {
  open: boolean;
  onClose: () => void;
  segment?: SegmentRecord | null;
  onSaved: (saved: SegmentRecord) => void;
  tags: TagOption[];
  lists: ListOption[];
}) {
  const [name, setName] = useState(segment?.name ?? "");
  const [description, setDescription] = useState(segment?.description ?? "");
  const [rules, setRules] = useState<SegmentRules>(
    segment?.rules ?? { operator: "and", conditions: [defaultLeaf()] }
  );
  const [pending, startTransition] = useTransition();
  const [previewLoading, startPreviewTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewSample, setPreviewSample] = useState<PreviewContact[]>([]);

  function handleOpen(open: boolean) {
    if (!open) {
      onClose();
    } else {
      setName(segment?.name ?? "");
      setDescription(segment?.description ?? "");
      setRules(segment?.rules ?? { operator: "and", conditions: [defaultLeaf()] });
      setError(null);
      setPreviewCount(null);
      setPreviewSample([]);
    }
  }

  function runPreview() {
    setError(null);
    startPreviewTransition(async () => {
      const result = await previewSegmentAction(rules);
      if (result.ok) {
        setPreviewCount(result.data.count);
        setPreviewSample(result.data.sample as PreviewContact[]);
      } else {
        toast.error(result.message ?? "Preview failed");
      }
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      if (segment) {
        const result = await updateSegmentAction(segment.id, { name, description: description || null, rules });
        if (result.ok) {
          toast.success("Segment updated");
          onSaved({
            ...segment,
            name: result.data.name,
            description: result.data.description,
            rules,
            matchedCount: previewCount ?? segment.matchedCount,
          });
          onClose();
        } else {
          setError(result.message ?? "Failed to update segment");
        }
      } else {
        const result = await createSegmentAction({ name, description: description || null, rules });
        if (result.ok) {
          toast.success("Segment created");
          onSaved({
            ...result.data,
            rules,
            matchedCount: previewCount ?? 0,
            createdAt: new Date(result.data.createdAt).toISOString(),
          });
          onClose();
        } else {
          setError(result.message ?? "Failed to create segment");
        }
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{segment ? "Edit segment" : "Create segment"}</DialogTitle>
          <DialogDescription>
            Define rules to dynamically match contacts.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="seg-name">
                Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="seg-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Active subscribers"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="seg-desc">Description</Label>
              <Input
                id="seg-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional description…"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Filter rules</Label>
            <RuleBuilder rules={rules} onChange={setRules} tags={tags} lists={lists} />
          </div>

          <PreviewPanel
            rules={rules}
            onPreview={runPreview}
            previewCount={previewCount}
            previewSample={previewSample}
            previewLoading={previewLoading}
          />

          {error && <p className="text-sm text-red-600">{error}</p>}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" disabled={pending || !name.trim()}>
              {pending ? "Saving…" : segment ? "Save changes" : "Create segment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Delete Dialog ─────────────────────────────────────────────────────────────

function DeleteSegmentDialog({
  open,
  onClose,
  segment,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  segment: SegmentRecord | null;
  onDeleted: (id: string) => void;
}) {
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    if (!segment) return;
    startTransition(async () => {
      const result = await deleteSegmentAction(segment.id);
      if (result.ok) {
        toast.success(`"${segment.name}" deleted`);
        onDeleted(segment.id);
        onClose();
      } else {
        toast.error(result.message ?? "Failed to delete segment");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete &ldquo;{segment?.name}&rdquo;?</DialogTitle>
          <DialogDescription>
            The segment definition will be deleted. Contacts are not affected.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>Cancel</Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleConfirm} disabled={pending}>
            {pending ? "Deleting…" : "Delete segment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export function SegmentsManager({ initialSegments, tags, lists }: SegmentsManagerProps) {
  const countById = useRef(
    new Map(initialSegments.map((segment) => [segment.id, segment.matchedCount])),
  );
  const { items: segments, refresh, upsert, remove } = useLiveCollection<SegmentRecord>(
    initialSegments,
    async () => {
      // Skip expensive per-segment counts on soft refresh; keep last known counts.
      const result = await listSegmentsAction({ withCounts: false });
      if (!result.ok) return null;
      return result.data.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        rules: s.rules as SegmentRecord["rules"],
        matchedCount: countById.current.get(s.id) ?? 0,
        createdAt: new Date(s.createdAt).toISOString(),
      }));
    },
  );
  const [showCreate, setShowCreate] = useState(false);
  const [editSegment, setEditSegment] = useState<SegmentRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SegmentRecord | null>(null);

  function handleSaved(saved: SegmentRecord) {
    countById.current.set(saved.id, saved.matchedCount);
    upsert(saved);
  }

  function handleDeleted(id: string) {
    countById.current.delete(id);
    remove(id);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          {segments.length} segment{segments.length !== 1 ? "s" : ""}
        </p>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" />
          New segment
        </Button>
      </div>

      {segments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-16 text-center">
          <PieChart className="mx-auto h-10 w-10 text-slate-300 mb-3" />
          <p className="text-sm font-medium text-slate-700">No segments yet</p>
          <p className="text-xs text-slate-400 mt-1">
            Segments dynamically match contacts based on rules.
          </p>
          <Button size="sm" className="mt-4" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" /> Create segment
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {segments.map((seg) => (
            <div key={seg.id} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50/60">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-50 flex-shrink-0">
                <PieChart className="h-4 w-4 text-violet-600" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 truncate">{seg.name}</p>
                {seg.description && (
                  <p className="text-xs text-slate-500 truncate">{seg.description}</p>
                )}
                <p className="text-xs text-slate-400 mt-0.5">
                  Created {formatDate(seg.createdAt)}
                </p>
              </div>
              <div className="flex-shrink-0">
                <Link
                  href={`/contacts?segmentId=${seg.id}`}
                  className="text-xs font-medium text-emerald-700 hover:underline underline-offset-2"
                >
                  {seg.matchedCount.toLocaleString()} contact
                  {seg.matchedCount !== 1 ? "s" : ""}
                </Link>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-400 hover:text-slate-700"
                  onClick={() => setEditSegment(seg)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="sr-only">Edit</span>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-400 hover:text-red-600"
                  onClick={() => setDeleteTarget(seg)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="sr-only">Delete</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SegmentFormDialog
        key="create"
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSaved={(saved) => {
          handleSaved(saved);
          setShowCreate(false);
        }}
        tags={tags}
        lists={lists}
      />
      <SegmentFormDialog
        key={editSegment?.id ?? "edit"}
        open={!!editSegment}
        onClose={() => setEditSegment(null)}
        segment={editSegment}
        onSaved={(saved) => {
          handleSaved(saved);
          setEditSegment(null);
        }}
        tags={tags}
        lists={lists}
      />
      <DeleteSegmentDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        segment={deleteTarget}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
