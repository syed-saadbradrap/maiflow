"use client";

import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Copy, GripVertical, Trash2 } from "lucide-react";
import type { BlockType, EmailBlock, EmailDocument } from "@/lib/email-designer/types";
import { BLOCK_LABELS } from "@/lib/email-designer/types";
import { sanitizeRichTextHtml } from "@/lib/security/html-sanitize";
import { cn } from "@/lib/utils/cn";

function SortableBlock({
  block,
  selected,
  onSelect,
  onDuplicate,
  onDelete,
}: {
  block: EmailBlock;
  selected: boolean;
  onSelect: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        "group relative rounded-md border bg-white",
        selected ? "border-emerald-500 ring-2 ring-emerald-200" : "border-slate-200",
        isDragging && "opacity-70",
      )}
      onClick={onSelect}
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-2 py-1.5">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <button
            type="button"
            className="cursor-grab text-slate-400 hover:text-slate-600"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          {BLOCK_LABELS[block.type]}
        </div>
        <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
          <button
            type="button"
            className="rounded p-1 text-slate-500 hover:bg-slate-100"
            onClick={(e) => {
              e.stopPropagation();
              onDuplicate();
            }}
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className="rounded p-1 text-red-500 hover:bg-red-50"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      <div className="px-3 py-3 text-sm text-slate-700">
        <BlockPreview block={block} />
      </div>
    </div>
  );
}

function BlockPreview({ block }: { block: EmailBlock }) {
  switch (block.type) {
    case "heading":
      return <div className="font-semibold">{block.content}</div>;
    case "text":
      return (
        <div
          className="line-clamp-3 text-slate-600"
          dangerouslySetInnerHTML={{ __html: sanitizeRichTextHtml(block.content) }}
        />
      );
    case "button":
      return (
        <span className="inline-flex rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white">
          {block.label}
        </span>
      );
    case "image":
    case "logo":
      return block.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={block.src} alt={block.alt} className="max-h-28 rounded object-contain" />
      ) : (
        <div className="rounded border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-400">
          No image selected
        </div>
      );
    case "divider":
      return <div className="border-t border-slate-300" />;
    case "spacer":
      return <div className="text-xs text-slate-400">Spacer · {block.height}px</div>;
    case "columns2":
      return <div className="text-xs text-slate-500">2 columns · {block.left.length + block.right.length} nested blocks</div>;
    case "columns3":
      return (
        <div className="text-xs text-slate-500">
          3 columns · {block.left.length + block.center.length + block.right.length} nested blocks
        </div>
      );
    case "social":
      return <div className="text-xs text-slate-500">{block.links.length} social links</div>;
    case "footer":
      return (
        <div className="text-xs text-slate-500">
          {block.companyName}
          <br />
          {block.address}
        </div>
      );
    case "html":
      return <pre className="max-h-24 overflow-auto rounded bg-slate-50 p-2 text-[11px]">{block.content}</pre>;
    case "video":
      return <div className="text-xs text-slate-500">Video → {block.videoUrl}</div>;
    case "product":
      return (
        <div>
          <div className="font-medium">{block.title}</div>
          <div className="text-xs text-slate-500">{block.price}</div>
        </div>
      );
    default:
      return null;
  }
}

export function DesignerCanvas({
  document,
  selectedBlockId,
  previewMode,
  onSelect,
  onReorder,
  onDuplicate,
  onDelete,
  onDropBlockType,
}: {
  document: EmailDocument;
  selectedBlockId: string | null;
  previewMode: "desktop" | "mobile";
  onSelect: (id: string) => void;
  onReorder: (from: number, to: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDropBlockType: (type: BlockType) => void;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = document.blocks.findIndex((block) => block.id === active.id);
    const newIndex = document.blocks.findIndex((block) => block.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    onReorder(oldIndex, newIndex);
    // ensure sortable visual sync via parent state
    void arrayMove;
  }

  return (
    <div
      className="flex min-h-[640px] justify-center rounded-xl border border-slate-200 bg-slate-100 p-4"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        const type = event.dataTransfer.getData("application/x-mailflow-block") as BlockType;
        if (type) onDropBlockType(type);
      }}
    >
      <div
        className={cn(
          "w-full rounded-lg bg-white shadow-sm transition-[max-width]",
          previewMode === "mobile" ? "max-w-[390px]" : "max-w-[640px]",
        )}
        style={{ backgroundColor: document.settings.contentBackgroundColor }}
      >
        <div className="border-b border-slate-100 px-4 py-2 text-xs text-slate-400">
          Canvas · {document.settings.contentWidth}px content width
        </div>
        <div className="space-y-2 p-3">
          {document.blocks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 px-4 py-16 text-center text-sm text-slate-500">
              Drag blocks here or click a block in the palette to start designing.
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext
                items={document.blocks.map((block) => block.id)}
                strategy={verticalListSortingStrategy}
              >
                {document.blocks.map((block) => (
                  <SortableBlock
                    key={block.id}
                    block={block}
                    selected={block.id === selectedBlockId}
                    onSelect={() => onSelect(block.id)}
                    onDuplicate={onDuplicate}
                    onDelete={onDelete}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </div>
      </div>
    </div>
  );
}
