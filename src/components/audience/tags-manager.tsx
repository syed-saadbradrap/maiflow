"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Plus, Pencil, Trash2, Tag as TagIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  createTagAction,
  updateTagAction,
  deleteTagAction,
  listTagsAction,
} from "@/server/actions/audience";
import { useLiveCollection } from "@/hooks/use-live-collection";

type TagRecord = {
  id: string;
  name: string;
  color: string;
  _count: { contacts: number };
};

interface TagsManagerProps {
  initialTags: TagRecord[];
}

const PRESET_COLORS = [
  "#16a34a", "#0ea5e9", "#8b5cf6", "#f97316", "#ec4899",
  "#14b8a6", "#84cc16", "#f59e0b", "#ef4444", "#6366f1",
];

function TagFormDialog({
  open,
  onClose,
  tag,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  tag?: TagRecord | null;
  onSaved: (saved: TagRecord) => void;
}) {
  const [name, setName] = useState(tag?.name ?? "");
  const [color, setColor] = useState(tag?.color ?? "#16a34a");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleOpen(open: boolean) {
    if (!open) {
      onClose();
    } else {
      setName(tag?.name ?? "");
      setColor(tag?.color ?? "#16a34a");
      setError(null);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      if (tag) {
        const result = await updateTagAction(tag.id, { name, color });
        if (result.ok) {
          toast.success("Tag updated");
          onSaved({ ...tag, name: result.data.name, color: result.data.color ?? "#16a34a" });
          onClose();
        } else {
          setError(result.message ?? "Failed to update tag");
        }
      } else {
        const result = await createTagAction({ name, color });
        if (result.ok) {
          toast.success("Tag created");
          onSaved({ ...result.data, color: result.data.color ?? "#16a34a", _count: { contacts: 0 } });
          onClose();
        } else {
          setError(result.message ?? "Failed to create tag");
        }
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tag ? "Edit tag" : "Create tag"}</DialogTitle>
          <DialogDescription>
            {tag ? "Rename or change the tag color." : "Create a new tag for your contacts."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tag-name">
              Name <span className="text-red-500">*</span>
            </Label>
            <Input
              id="tag-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VIP customer"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Color</Label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full transition-transform hover:scale-110 ${
                    color === c ? "ring-2 ring-offset-2 ring-slate-900 scale-110" : ""
                  }`}
                  style={{ backgroundColor: c }}
                  title={c}
                  aria-label={`Select color ${c}`}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-7 w-7 cursor-pointer rounded-full border-0 p-0"
                title="Custom color"
              />
            </div>
          </div>
          {/* Preview */}
          {name && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Preview:</span>
              <span
                className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium"
                style={{ borderColor: color + "60", color }}
              >
                {name}
              </span>
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>Cancel</Button>
            </DialogClose>
            <Button type="submit" disabled={pending || !name.trim()}>
              {pending ? "Saving…" : tag ? "Save changes" : "Create tag"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteTagDialog({
  open,
  onClose,
  tag,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  tag: TagRecord | null;
  onDeleted: (id: string) => void;
}) {
  const [pending, startTransition] = useTransition();

  function handleConfirm() {
    if (!tag) return;
    startTransition(async () => {
      const result = await deleteTagAction(tag.id);
      if (result.ok) {
        toast.success(`"${tag.name}" deleted`);
        onDeleted(tag.id);
        onClose();
      } else {
        toast.error(result.message ?? "Failed to delete tag");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete &ldquo;{tag?.name}&rdquo;?</DialogTitle>
          <DialogDescription>
            The tag will be removed from all contacts. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>Cancel</Button>
          </DialogClose>
          <Button variant="destructive" onClick={handleConfirm} disabled={pending}>
            {pending ? "Deleting…" : "Delete tag"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TagsManager({ initialTags }: TagsManagerProps) {
  const { items: tags, refresh, upsert, remove } = useLiveCollection<TagRecord>(
    initialTags,
    async () => {
      const result = await listTagsAction();
      if (!result.ok) return null;
      return result.data.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color ?? "#16a34a",
        _count: { contacts: t._count.contacts },
      }));
    },
  );
  const [showCreate, setShowCreate] = useState(false);
  const [editTag, setEditTag] = useState<TagRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TagRecord | null>(null);

  function handleSaved(saved: TagRecord) {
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
          {tags.length} tag{tags.length !== 1 ? "s" : ""}
        </p>
        <Button size="sm" onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" />
          New tag
        </Button>
      </div>

      {tags.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-16 text-center">
          <TagIcon className="mx-auto h-10 w-10 text-slate-300 mb-3" />
          <p className="text-sm font-medium text-slate-700">No tags yet</p>
          <p className="text-xs text-slate-400 mt-1">Create tags to categorize and filter contacts.</p>
          <Button size="sm" className="mt-4" onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" /> Create tag
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {tags.map((tag) => (
            <div key={tag.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50/60">
              <div
                className="h-3 w-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: tag.color }}
              />
              <div className="min-w-0 flex-1">
                <span
                  className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium"
                  style={{ borderColor: tag.color + "60", color: tag.color }}
                >
                  {tag.name}
                </span>
              </div>
              <Link
                href={`/contacts?tagId=${tag.id}`}
                className="text-xs text-emerald-700 hover:underline underline-offset-2 flex-shrink-0"
              >
                {tag._count.contacts.toLocaleString()} contact{tag._count.contacts !== 1 ? "s" : ""}
              </Link>
              <div className="flex items-center gap-1 flex-shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-400 hover:text-slate-700"
                  onClick={() => setEditTag(tag)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="sr-only">Edit</span>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-slate-400 hover:text-red-600"
                  onClick={() => setDeleteTarget(tag)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="sr-only">Delete</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <TagFormDialog
        key="create"
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onSaved={(saved) => {
          handleSaved(saved);
          setShowCreate(false);
        }}
      />
      <TagFormDialog
        key={editTag?.id ?? "edit"}
        open={!!editTag}
        onClose={() => setEditTag(null)}
        tag={editTag}
        onSaved={(saved) => {
          handleSaved(saved);
          setEditTag(null);
        }}
      />
      <DeleteTagDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        tag={deleteTarget}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
