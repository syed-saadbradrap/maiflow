"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Plus, Pencil, Trash2, List, Users } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  createListAction,
  renameListAction,
  deleteListAction,
  listListsAction,
} from "@/server/actions/audience";
import { useLiveCollection } from "@/hooks/use-live-collection";

type ListRecord = {
  id: string;
  name: string;
  description: string | null;
  _count: { members: number };
};

interface ListsManagerProps {
  initialLists: ListRecord[];
}

// ── Create / Edit Dialog ──────────────────────────────────────────────────────

function ListFormDialog({
  open,
  onClose,
  list,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  list?: ListRecord | null;
  onSaved: (saved: ListRecord) => void;
}) {
  const [name, setName] = useState(list?.name ?? "");
  const [description, setDescription] = useState(list?.description ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Reset when dialog opens with a different list
  function handleOpenChange(open: boolean) {
    if (!open) {
      onClose();
    } else {
      setName(list?.name ?? "");
      setDescription(list?.description ?? "");
      setError(null);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      if (list) {
        const result = await renameListAction(list.id, { name, description: description || null });
        if (result.ok) {
          toast.success("List updated");
          onSaved({ ...list, name: result.data.name, description: result.data.description });
          onClose();
        } else {
          setError(result.message ?? "Failed to update list");
        }
      } else {
        const result = await createListAction({ name, description: description || null });
        if (result.ok) {
          toast.success("List created");
          onSaved({ ...result.data, _count: { members: 0 } });
          onClose();
        } else {
          setError(result.message ?? "Failed to create list");
        }
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{list ? "Edit list" : "Create list"}</DialogTitle>
          <DialogDescription>
            {list ? "Rename or update the description." : "Create a new contact list."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="list-name">
              Name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="list-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Newsletter subscribers"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="list-desc">Description</Label>
            <Textarea
              id="list-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional description…"
              rows={2}
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" disabled={pending || !name.trim()}>
              {pending ? "Saving…" : list ? "Save changes" : "Create list"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Delete Confirmation ───────────────────────────────────────────────────────

function DeleteListDialog({
  open,
  onClose,
  list,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  list: ListRecord | null;
  onDeleted: (id: string) => void;
}) {
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    if (!list) return;
    startTransition(async () => {
      const result = await deleteListAction(list.id);
      if (result.ok) {
        toast.success(`"${list.name}" deleted`);
        onDeleted(list.id);
        onClose();
      } else {
        toast.error(result.message ?? "Failed to delete list");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete &ldquo;{list?.name}&rdquo;?</DialogTitle>
          <DialogDescription>
            Contacts will not be deleted, only removed from this list. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>Cancel</Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleConfirm} disabled={pending}>
            {pending ? "Deleting…" : "Delete list"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export function ListsManager({ initialLists }: ListsManagerProps) {
  const { items: lists, refresh, upsert, remove } = useLiveCollection<ListRecord>(
    initialLists,
    async () => {
      const result = await listListsAction();
      if (!result.ok) return null;
      return result.data.map((l) => ({
        id: l.id,
        name: l.name,
        description: l.description,
        _count: { members: l._count.members },
      }));
    },
  );
  const [showCreate, setShowCreate] = useState(false);
  const [editList, setEditList] = useState<ListRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ListRecord | null>(null);

  function handleSaved(saved: ListRecord) {
    upsert(saved);
    void refresh();
  }

  function handleDeleted(id: string) {
    remove(id);
    void refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">
          {lists.length} list{lists.length !== 1 ? "s" : ""}
        </p>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" />
          New list
        </Button>
      </div>

      {lists.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-16 text-center">
          <List className="mx-auto h-10 w-10 text-slate-300 mb-3" />
          <p className="text-sm font-medium text-slate-700">No lists yet</p>
          <p className="text-xs text-slate-400 mt-1">Create your first list to organize contacts.</p>
          <Button size="sm" className="mt-4" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" /> Create list
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {lists.map((list) => (
            <div key={list.id} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50/60">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 flex-shrink-0">
                <List className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 truncate">{list.name}</p>
                {list.description && (
                  <p className="text-xs text-slate-500 truncate">{list.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <Link
                  href={`/contacts?listId=${list.id}`}
                  className="flex items-center gap-1 text-xs text-emerald-700 hover:underline underline-offset-2"
                >
                  <Users className="h-3 w-3" aria-hidden />
                  {list._count.members.toLocaleString()} member
                  {list._count.members !== 1 ? "s" : ""}
                </Link>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-400 hover:text-slate-700"
                  onClick={() => setEditList(list)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="sr-only">Edit</span>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-400 hover:text-red-600"
                  onClick={() => setDeleteTarget(list)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="sr-only">Delete</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ListFormDialog
        key="create"
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSaved={handleSaved}
      />
      <ListFormDialog
        key={editList?.id ?? "edit"}
        open={!!editList}
        onClose={() => setEditList(null)}
        list={editList}
        onSaved={(saved) => {
          handleSaved(saved);
          setEditList(null);
        }}
      />
      <DeleteListDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        list={deleteTarget}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
