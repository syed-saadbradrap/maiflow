"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Plus,
  Upload,
  Download,
  Trash2,
  Tag,
  List,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/audience/status-badge";
import {
  ContactFormFields,
  EMPTY_CONTACT_FORM,
  parseCustomFields,
  type ContactFormState,
} from "@/components/audience/contact-form-fields";
import {
  listContactsAction,
  createContactAction,
  deleteContactsAction,
  bulkTagContactsAction,
  bulkListContactsAction,
  getAudiencePickerOptionsAction,
} from "@/server/actions/audience";
import { formatDate } from "@/lib/utils/format";
import { contactStatuses, consentStatuses } from "@/lib/validations/audience";

// ── Types ────────────────────────────────────────────────────────────────────

type TagOption = { id: string; name: string; color: string };
type ListOption = { id: string; name: string };

type ContactRow = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  phone: string | null;
  status: string;
  consentStatus: string;
  suppressed: boolean;
  createdAt: Date | string;
  lastActivityAt: Date | string | null;
  tagAssignments: { tag: TagOption }[];
  listMemberships: { list: ListOption }[];
};

type PageResult = {
  items: ContactRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

type SortKey = "createdAt" | "email" | "firstName" | "lastName" | "company" | "lastActivityAt" | "status";

type FilterState = {
  q: string;
  status: string;
  consentStatus: string;
  tagId: string;
  listId: string;
  segmentId: string;
  sort: SortKey;
  order: "asc" | "desc";
  page: number;
};

const DEFAULT_FILTERS: FilterState = {
  q: "",
  status: "",
  consentStatus: "",
  tagId: "",
  listId: "",
  segmentId: "",
  sort: "createdAt",
  order: "desc",
  page: 1,
};

// ── Props ────────────────────────────────────────────────────────────────────

interface ContactsTableProps {
  initialData: PageResult;
  initialTags: TagOption[];
  initialLists: ListOption[];
}

// ── Add Contact Dialog ────────────────────────────────────────────────────────

function AddContactDialog({
  open,
  onClose,
  onCreated,
  tags,
  lists,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  tags: TagOption[];
  lists: ListOption[];
}) {
  const [form, setForm] = useState<ContactFormState>(EMPTY_CONTACT_FORM);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function merge(patch: Partial<ContactFormState>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const customFields = parseCustomFields(form.customFieldsRaw);
    startTransition(async () => {
      const result = await createContactAction({
        email: form.email,
        firstName: form.firstName || null,
        lastName: form.lastName || null,
        phone: form.phone || null,
        company: form.company || null,
        address: form.address || null,
        birthday: form.birthday || null,
        source: form.source || null,
        status: (form.status as never) || undefined,
        consentStatus: (form.consentStatus as never) || undefined,
        consentSource: form.consentSource || null,
        consentAt: form.consentAt || null,
        customFields: Object.keys(customFields).length ? customFields : undefined,
        tagIds: form.tagIds.length ? form.tagIds : undefined,
        listIds: form.listIds.length ? form.listIds : undefined,
        note: form.note || null,
      });
      if (result.ok) {
        toast.success("Contact created");
        setForm(EMPTY_CONTACT_FORM);
        onCreated();
        onClose();
      } else {
        setError(result.message ?? "Failed to create contact");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-slate-100 px-6 py-4">
          <DialogTitle>Add contact</DialogTitle>
          <DialogDescription>Create a new contact in your workspace.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            <ContactFormFields
              value={form}
              onChange={merge}
              tags={tags}
              lists={lists}
              showNote
            />
            {error ? (
              <p className="mt-3 text-sm text-red-600" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter className="shrink-0 border-t border-slate-100 px-6 py-4">
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending || !form.email}>
              {pending ? "Creating…" : "Create contact"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Bulk Delete Dialog ────────────────────────────────────────────────────────

function BulkDeleteDialog({
  open,
  onClose,
  contactIds,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  contactIds: string[];
  onDeleted: () => void;
}) {
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    startTransition(async () => {
      const result = await deleteContactsAction({ contactIds });
      if (result.ok) {
        toast.success(`Deleted ${contactIds.length} contact${contactIds.length !== 1 ? "s" : ""}`);
        onDeleted();
        onClose();
      } else {
        toast.error(result.message ?? "Failed to delete contacts");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {contactIds.length} contact{contactIds.length !== 1 ? "s" : ""}?</DialogTitle>
          <DialogDescription>
            This action is permanent and cannot be undone. All associated data will be removed.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>
              Cancel
            </Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleConfirm} disabled={pending}>
            {pending ? "Deleting…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Bulk Tag Dialog ───────────────────────────────────────────────────────────

function BulkTagDialog({
  open,
  onClose,
  contactIds,
  tags,
  onTagged,
}: {
  open: boolean;
  onClose: () => void;
  contactIds: string[];
  tags: TagOption[];
  onTagged: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleConfirm() {
    startTransition(async () => {
      const result = await bulkTagContactsAction({ contactIds, tagIds: selected });
      if (result.ok) {
        toast.success(`Tagged ${contactIds.length} contact${contactIds.length !== 1 ? "s" : ""}`);
        setSelected([]);
        onTagged();
        onClose();
      } else {
        toast.error(result.message ?? "Failed to tag contacts");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add tags to {contactIds.length} contact{contactIds.length !== 1 ? "s" : ""}</DialogTitle>
          <DialogDescription>Select tags to assign.</DialogDescription>
        </DialogHeader>
        <div className="max-h-60 overflow-y-auto space-y-2 py-2">
          {tags.length === 0 && (
            <p className="text-sm text-slate-500">No tags yet. Create tags first.</p>
          )}
          {tags.map((tag) => (
            <label key={tag.id} className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-slate-50">
              <Checkbox checked={selected.includes(tag.id)} onCheckedChange={() => toggle(tag.id)} />
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tag.color ?? "#16a34a" }} />
              <span className="text-sm">{tag.name}</span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>Cancel</Button>
          </DialogClose>
          <Button onClick={handleConfirm} disabled={pending || selected.length === 0}>
            {pending ? "Tagging…" : "Apply tags"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Bulk List Dialog ──────────────────────────────────────────────────────────

function BulkListDialog({
  open,
  onClose,
  contactIds,
  lists,
  onListed,
}: {
  open: boolean;
  onClose: () => void;
  contactIds: string[];
  lists: ListOption[];
  onListed: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleConfirm() {
    startTransition(async () => {
      const result = await bulkListContactsAction({ contactIds, listIds: selected });
      if (result.ok) {
        toast.success(`Added to ${selected.length} list${selected.length !== 1 ? "s" : ""}`);
        setSelected([]);
        onListed();
        onClose();
      } else {
        toast.error(result.message ?? "Failed to add to lists");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add {contactIds.length} contact{contactIds.length !== 1 ? "s" : ""} to lists</DialogTitle>
          <DialogDescription>Select lists to add the contacts to.</DialogDescription>
        </DialogHeader>
        <div className="max-h-60 overflow-y-auto space-y-2 py-2">
          {lists.length === 0 && (
            <p className="text-sm text-slate-500">No lists yet. Create a list first.</p>
          )}
          {lists.map((list) => (
            <label key={list.id} className="flex cursor-pointer items-center gap-3 rounded-md p-2 hover:bg-slate-50">
              <Checkbox checked={selected.includes(list.id)} onCheckedChange={() => toggle(list.id)} />
              <span className="text-sm">{list.name}</span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>Cancel</Button>
          </DialogClose>
          <Button onClick={handleConfirm} disabled={pending || selected.length === 0}>
            {pending ? "Adding…" : "Add to lists"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Sort button helper ────────────────────────────────────────────────────────

function SortButton({
  col,
  current,
  order,
  onSort,
  children,
}: {
  col: SortKey;
  current: SortKey;
  order: "asc" | "desc";
  onSort: (col: SortKey) => void;
  children: React.ReactNode;
}) {
  const active = col === current;
  const Icon = active ? (order === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <button
      type="button"
      onClick={() => onSort(col)}
      className={`flex items-center gap-1 text-xs font-semibold uppercase tracking-wide transition-colors ${
        active ? "text-emerald-700" : "text-slate-500 hover:text-slate-700"
      }`}
    >
      {children}
      <Icon className="h-3 w-3" />
    </button>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export function ContactsTable({ initialData, initialTags, initialLists }: ContactsTableProps) {
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState<FilterState>(() => ({
    ...DEFAULT_FILTERS,
    q: searchParams.get("q") ?? "",
    status: searchParams.get("status") ?? "",
    consentStatus: searchParams.get("consentStatus") ?? "",
    tagId: searchParams.get("tagId") ?? "",
    listId: searchParams.get("listId") ?? "",
    segmentId: searchParams.get("segmentId") ?? "",
    sort: (searchParams.get("sort") as SortKey) || "createdAt",
    order: searchParams.get("order") === "asc" ? "asc" : "desc",
    page: Number(searchParams.get("page") ?? "1") || 1,
  }));
  const [data, setData] = useState<PageResult>(initialData);
  const [loading, startTransition] = useTransition();
  const [selected, setSelected] = useState<string[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showTag, setShowTag] = useState(false);
  const [showList, setShowList] = useState(false);
  const [tags, setTags] = useState<TagOption[]>(initialTags);
  const [lists, setLists] = useState<ListOption[]>(initialLists);

  const lastOptionsFetch = useRef(Date.now());
  const refreshAudienceOptions = useCallback(async (force = false) => {
    if (!force && Date.now() - lastOptionsFetch.current < 45_000) return;
    const result = await getAudiencePickerOptionsAction();
    if (!result.ok) return;
    lastOptionsFetch.current = Date.now();
    setLists(result.data.lists);
    setTags(result.data.tags);
  }, []);

  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "visible") void refreshAudienceOptions(false);
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [refreshAudienceOptions]);

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestFiltersRef = useRef(filters);
  const fetchSeqRef = useRef(0);
  const skipInitialFetchRef = useRef(true);

  useEffect(() => {
    latestFiltersRef.current = filters;
  }, [filters]);

  const fetchContacts = useCallback((f: FilterState) => {
    const seq = ++fetchSeqRef.current;
    startTransition(async () => {
      const result = await listContactsAction({
        q: f.q || undefined,
        page: f.page,
        pageSize: 25,
        sort: f.sort,
        order: f.order,
        status: (f.status as never) || undefined,
        consentStatus: (f.consentStatus as never) || undefined,
        tagId: f.tagId || undefined,
        listId: f.listId || undefined,
        segmentId: f.segmentId || undefined,
      });
      if (seq !== fetchSeqRef.current) return;
      if (result.ok) {
        setData(result.data as PageResult);
        setSelected([]);
      } else {
        toast.error(result.message ?? "Failed to load contacts");
      }
    });
  }, []);

  // Whenever filters change (except q which is debounced), reload.
  // Skip the first run — SSR already loaded matching searchParams.
  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    fetchContacts(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.status, filters.consentStatus, filters.tagId, filters.listId, filters.segmentId, filters.sort, filters.order, filters.page]);

  function handleSearchChange(e: React.ChangeEvent<HTMLInputElement>) {
    const q = e.target.value;
    setFilters((prev) => ({ ...prev, q, page: 1 }));
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      fetchContacts({ ...latestFiltersRef.current, q, page: 1 });
    }, 350);
  }

  function setFilter<K extends keyof FilterState>(key: K, value: FilterState[K]) {
    setFilters((prev) => ({
      ...prev,
      [key]: value,
      ...(key === "page" ? {} : { page: 1 }),
    }));
  }

  function handleSort(col: SortKey) {
    setFilters((prev) => ({
      ...prev,
      sort: col,
      order: prev.sort === col ? (prev.order === "asc" ? "desc" : "asc") : "desc",
      page: 1,
    }));
  }

  const allIds = data.items.map((c) => c.id);
  const allSelected = allIds.length > 0 && allIds.every((id) => selected.includes(id));

  function toggleAll() {
    setSelected(allSelected ? [] : allIds);
  }

  function toggleOne(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function clearFilters() {
    setFilters(DEFAULT_FILTERS);
    fetchContacts(DEFAULT_FILTERS);
  }

  const hasActiveFilters =
    filters.q || filters.status || filters.consentStatus || filters.tagId || filters.listId || filters.segmentId;

  // Build export URL with current query params
  const exportParams = new URLSearchParams();
  if (filters.q) exportParams.set("q", filters.q);
  if (filters.status) exportParams.set("status", filters.status);
  if (filters.consentStatus) exportParams.set("consentStatus", filters.consentStatus);
  if (filters.tagId) exportParams.set("tagId", filters.tagId);
  if (filters.listId) exportParams.set("listId", filters.listId);
  if (filters.segmentId) exportParams.set("segmentId", filters.segmentId);
  exportParams.set("sort", filters.sort);
  exportParams.set("order", filters.order);
  const exportUrl = `/api/contacts/export?${exportParams.toString()}`;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search contacts…"
            value={filters.q}
            onChange={handleSearchChange}
            className="pl-9"
          />
        </div>

        {/* Status filter */}
        <Select value={filters.status || "_all"} onValueChange={(v) => setFilter("status", v === "_all" ? "" : v)}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_all">All statuses</SelectItem>
            {contactStatuses.map((s) => (
              <SelectItem key={s} value={s}>{s.replaceAll("_", " ")}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Consent filter */}
        <Select value={filters.consentStatus || "_all"} onValueChange={(v) => setFilter("consentStatus", v === "_all" ? "" : v)}>
          <SelectTrigger className="w-36">
            <SelectValue placeholder="All consent" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="_all">All consent</SelectItem>
            {consentStatuses.map((s) => (
              <SelectItem key={s} value={s}>{s.replaceAll("_", " ")}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Tag filter */}
        {tags.length > 0 && (
          <Select value={filters.tagId || "_all"} onValueChange={(v) => setFilter("tagId", v === "_all" ? "" : v)}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="All tags" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">All tags</SelectItem>
              {tags.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {/* List filter */}
        {lists.length > 0 && (
          <Select value={filters.listId || "_all"} onValueChange={(v) => setFilter("listId", v === "_all" ? "" : v)}>
            <SelectTrigger className="w-36">
              <SelectValue placeholder="All lists" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="_all">All lists</SelectItem>
              {lists.map((l) => (
                <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1 text-slate-500">
            <X className="h-3.5 w-3.5" />
            Clear
          </Button>
        )}

        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/contacts/import">
              <Upload className="h-4 w-4" />
              Import
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={exportUrl} download="contacts.csv">
              <Download className="h-4 w-4" />
              Export
            </a>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              void refreshAudienceOptions(true);
              setShowAdd(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add contact
          </Button>
        </div>
      </div>

      {/* Bulk action bar */}
      {selected.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2">
          <span className="text-sm font-medium text-emerald-800">
            {selected.length} selected
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void refreshAudienceOptions(true);
                setShowTag(true);
              }}
            >
              <Tag className="h-3.5 w-3.5" />
              Add tags
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void refreshAudienceOptions(true);
                setShowList(true);
              }}
            >
              <List className="h-3.5 w-3.5" />
              Add to list
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="border-red-200 text-red-600 hover:bg-red-50"
              onClick={() => setShowDelete(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
            <button
              type="button"
              onClick={() => setSelected([])}
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox checked={allSelected} onCheckedChange={toggleAll} />
              </TableHead>
              <TableHead>
                <SortButton col="email" current={filters.sort} order={filters.order} onSort={handleSort}>
                  Email
                </SortButton>
              </TableHead>
              <TableHead>
                <SortButton col="firstName" current={filters.sort} order={filters.order} onSort={handleSort}>
                  Name
                </SortButton>
              </TableHead>
              <TableHead className="hidden md:table-cell">
                <SortButton col="company" current={filters.sort} order={filters.order} onSort={handleSort}>
                  Company
                </SortButton>
              </TableHead>
              <TableHead>
                <SortButton col="status" current={filters.sort} order={filters.order} onSort={handleSort}>
                  Status
                </SortButton>
              </TableHead>
              <TableHead className="hidden lg:table-cell">Tags</TableHead>
              <TableHead className="hidden xl:table-cell">
                <SortButton col="createdAt" current={filters.sort} order={filters.order} onSort={handleSort}>
                  Created
                </SortButton>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow>
                <TableCell colSpan={7} className="py-16 text-center text-sm text-slate-400">
                  Loading…
                </TableCell>
              </TableRow>
            )}
            {!loading && data.items.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-16 text-center text-sm text-slate-400">
                  {hasActiveFilters ? "No contacts match your filters." : "No contacts yet. Add or import your first contact."}
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              data.items.map((contact) => (
                <TableRow key={contact.id} data-state={selected.includes(contact.id) ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox
                      checked={selected.includes(contact.id)}
                      onCheckedChange={() => toggleOne(contact.id)}
                    />
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`/contacts/${contact.id}`}
                      className="font-medium text-slate-900 hover:text-emerald-700 hover:underline underline-offset-2"
                    >
                      {contact.email}
                    </Link>
                  </TableCell>
                  <TableCell className="text-slate-600">
                    {[contact.firstName, contact.lastName].filter(Boolean).join(" ") || (
                      <span className="text-slate-400">—</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-slate-600 md:table-cell">
                    {contact.company ?? <span className="text-slate-400">—</span>}
                  </TableCell>
                  <TableCell>
                    <StatusBadge value={contact.status} />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {contact.tagAssignments.slice(0, 3).map(({ tag }) => (
                        <Badge
                          key={tag.id}
                          variant="outline"
                          className="text-xs"
                          style={{ borderColor: tag.color + "60", color: tag.color }}
                        >
                          {tag.name}
                        </Badge>
                      ))}
                      {contact.tagAssignments.length > 3 && (
                        <Badge variant="secondary" className="text-xs">
                          +{contact.tagAssignments.length - 3}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-slate-500 xl:table-cell">
                    {formatDate(contact.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          {data.total === 0
            ? "No contacts"
            : `${(data.page - 1) * data.pageSize + 1}–${Math.min(data.page * data.pageSize, data.total)} of ${data.total.toLocaleString()}`}
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={filters.page <= 1}
            onClick={() => setFilter("page", filters.page - 1)}
            className="h-8 w-8 p-0"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="px-2">
            {data.page} / {data.pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={filters.page >= data.pageCount}
            onClick={() => setFilter("page", filters.page + 1)}
            className="h-8 w-8 p-0"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Dialogs */}
      <AddContactDialog
        open={showAdd}
        onClose={() => setShowAdd(false)}
        onCreated={() => {
          // Clear search/filters so the new contact is visible immediately
          // (otherwise an active search can hide it until a full reload).
          if (searchTimer.current) clearTimeout(searchTimer.current);
          const next = { ...DEFAULT_FILTERS };
          latestFiltersRef.current = next;
          setFilters(next);
          fetchContacts(next);
        }}
        tags={tags}
        lists={lists}
      />
      <BulkDeleteDialog
        open={showDelete}
        onClose={() => setShowDelete(false)}
        contactIds={selected}
        onDeleted={() => {
          fetchContacts(latestFiltersRef.current);
        }}
      />
      <BulkTagDialog
        open={showTag}
        onClose={() => setShowTag(false)}
        contactIds={selected}
        tags={tags}
        onTagged={() => {
          fetchContacts(latestFiltersRef.current);
        }}
      />
      <BulkListDialog
        open={showList}
        onClose={() => setShowList(false)}
        contactIds={selected}
        lists={lists}
        onListed={() => {
          fetchContacts(latestFiltersRef.current);
        }}
      />
    </div>
  );
}
