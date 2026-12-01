"use client";

import {
  Columns2,
  Columns3,
  Code2,
  Heading,
  ImageIcon,
  Minus,
  MousePointerClick,
  Share2,
  ShoppingBag,
  MoveVertical,
  Type,
  Video,
  BadgeCheck,
  PanelBottom,
} from "lucide-react";
import { BLOCK_LABELS, type BlockType } from "@/lib/email-designer/types";

const ITEMS: Array<{ type: BlockType; icon: React.ComponentType<{ className?: string }> }> = [
  { type: "heading", icon: Heading },
  { type: "text", icon: Type },
  { type: "image", icon: ImageIcon },
  { type: "button", icon: MousePointerClick },
  { type: "divider", icon: Minus },
  { type: "spacer", icon: MoveVertical },
  { type: "columns2", icon: Columns2 },
  { type: "columns3", icon: Columns3 },
  { type: "social", icon: Share2 },
  { type: "logo", icon: BadgeCheck },
  { type: "footer", icon: PanelBottom },
  { type: "html", icon: Code2 },
  { type: "video", icon: Video },
  { type: "product", icon: ShoppingBag },
];

export function BlockPalette({ onAdd }: { onAdd: (type: BlockType) => void }) {
  return (
    <div className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Blocks</h2>
      <div className="grid grid-cols-1 gap-1.5">
        {ITEMS.map(({ type, icon: Icon }) => (
          <button
            key={type}
            type="button"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData("application/x-mailflow-block", type);
              event.dataTransfer.effectAllowed = "copy";
            }}
            onClick={() => onAdd(type)}
            className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-left text-sm text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
          >
            <Icon className="h-4 w-4 text-slate-500" />
            <span>{BLOCK_LABELS[type]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
