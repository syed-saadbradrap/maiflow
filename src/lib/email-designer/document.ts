import { nanoid } from "nanoid";
import type {
  BlockType,
  ColumnChild,
  EmailBlock,
  EmailDocument,
  EmailDocumentSettings,
} from "@/lib/email-designer/types";
import { DEFAULT_EMAIL_SETTINGS } from "@/lib/email-designer/types";

export function createEmptyDocument(
  settings?: Partial<EmailDocumentSettings>,
): EmailDocument {
  return {
    version: 1,
    settings: { ...DEFAULT_EMAIL_SETTINGS, ...settings },
    blocks: [],
  };
}

export function createBlock(type: BlockType): EmailBlock {
  const id = nanoid(10);
  switch (type) {
    case "heading":
      return {
        id,
        type,
        content: "Section heading",
        level: 2,
        style: { align: "left", fontSize: 28, fontWeight: "700", paddingTop: 16, paddingBottom: 8 },
      };
    case "text":
      return {
        id,
        type,
        content:
          "Write your message here. You can use personalization like {{first_name|there}}.",
        style: { align: "left", fontSize: 16, lineHeight: 1.6, paddingTop: 8, paddingBottom: 8 },
      };
    case "image":
      return {
        id,
        type,
        src: "",
        alt: "Image",
        width: 560,
        style: { align: "center", paddingTop: 12, paddingBottom: 12 },
      };
    case "button":
      return {
        id,
        type,
        label: "Call to action",
        href: "https://example.com",
        buttonColor: "#059669",
        textColor: "#ffffff",
        style: { align: "center", paddingTop: 16, paddingBottom: 16, borderRadius: 6 },
      };
    case "divider":
      return {
        id,
        type,
        color: "#e2e8f0",
        thickness: 1,
        style: { paddingTop: 16, paddingBottom: 16 },
      };
    case "spacer":
      return { id, type, height: 24 };
    case "columns2":
      return {
        id,
        type,
        gap: 16,
        left: [createColumnChild("heading"), createColumnChild("text")],
        right: [createColumnChild("heading"), createColumnChild("text")],
        style: { paddingTop: 8, paddingBottom: 8 },
      };
    case "columns3":
      return {
        id,
        type,
        gap: 12,
        left: [createColumnChild("text")],
        center: [createColumnChild("text")],
        right: [createColumnChild("text")],
        style: { paddingTop: 8, paddingBottom: 8 },
      };
    case "social":
      return {
        id,
        type,
        iconSize: 28,
        links: [
          { network: "facebook", url: "https://facebook.com" },
          { network: "twitter", url: "https://x.com" },
          { network: "instagram", url: "https://instagram.com" },
          { network: "linkedin", url: "https://linkedin.com" },
        ],
        style: { align: "center", paddingTop: 16, paddingBottom: 16 },
      };
    case "logo":
      return {
        id,
        type,
        src: "",
        alt: "Logo",
        width: 140,
        style: { align: "center", paddingTop: 20, paddingBottom: 12 },
      };
    case "footer":
      return {
        id,
        type,
        companyName: "{{company|Your Company}}",
        address: "{{mailing_address|123 Main St}}",
        showUnsubscribe: true,
        style: {
          align: "center",
          fontSize: 12,
          textColor: "#64748b",
          paddingTop: 24,
          paddingBottom: 24,
        },
      };
    case "html":
      return {
        id,
        type,
        content: "<p style=\"margin:0;\">Custom <strong>HTML</strong> content</p>",
        style: { paddingTop: 8, paddingBottom: 8 },
      };
    case "video":
      return {
        id,
        type,
        thumbnailUrl: "",
        videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        alt: "Watch video",
        width: 560,
        style: { align: "center", paddingTop: 12, paddingBottom: 12 },
      };
    case "product":
      return {
        id,
        type,
        imageUrl: "",
        title: "Product name",
        description: "Short product description goes here.",
        price: "$49",
        buttonLabel: "Shop now",
        buttonUrl: "https://example.com/product",
        style: { paddingTop: 16, paddingBottom: 16, align: "center" },
      };
    default: {
      const _exhaustive: never = type;
      throw new Error(`Unknown block type: ${_exhaustive}`);
    }
  }
}

function createColumnChild(type: "heading" | "text" | "image" | "button" | "spacer" | "html"): ColumnChild {
  return createBlock(type) as ColumnChild;
}

export function duplicateBlock(block: EmailBlock): EmailBlock {
  const clone = structuredClone(block);
  clone.id = nanoid(10);
  if (clone.type === "columns2") {
    clone.left = clone.left.map((child) => ({ ...structuredClone(child), id: nanoid(10) }));
    clone.right = clone.right.map((child) => ({ ...structuredClone(child), id: nanoid(10) }));
  }
  if (clone.type === "columns3") {
    clone.left = clone.left.map((child) => ({ ...structuredClone(child), id: nanoid(10) }));
    clone.center = clone.center.map((child) => ({ ...structuredClone(child), id: nanoid(10) }));
    clone.right = clone.right.map((child) => ({ ...structuredClone(child), id: nanoid(10) }));
  }
  return clone;
}

export function moveBlock(blocks: EmailBlock[], fromIndex: number, toIndex: number) {
  if (fromIndex === toIndex) return blocks;
  if (fromIndex < 0 || toIndex < 0 || fromIndex >= blocks.length || toIndex >= blocks.length) {
    return blocks;
  }
  const next = [...blocks];
  const [item] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, item);
  return next;
}

export function updateBlockInDocument(
  document: EmailDocument,
  blockId: string,
  updater: (block: EmailBlock) => EmailBlock,
): EmailDocument {
  return {
    ...document,
    blocks: document.blocks.map((block) => (block.id === blockId ? updater(block) : block)),
  };
}

export function findBlock(document: EmailDocument, blockId: string) {
  return document.blocks.find((block) => block.id === blockId) ?? null;
}

export function documentToPlainText(document: EmailDocument): string {
  const parts: string[] = [];
  for (const block of document.blocks) {
    switch (block.type) {
      case "heading":
      case "text":
        parts.push(stripHtml(block.content));
        break;
      case "button":
        parts.push(`${block.label}: ${block.href}`);
        break;
      case "footer":
        parts.push(`${block.companyName}\n${block.address}`);
        if (block.showUnsubscribe) parts.push("Unsubscribe: {{unsubscribe_url}}");
        break;
      case "product":
        parts.push(`${block.title}\n${block.description}\n${block.price}\n${block.buttonUrl}`);
        break;
      case "html":
        parts.push(stripHtml(block.content));
        break;
      case "columns2":
        parts.push(
          [...block.left, ...block.right]
            .map((child) => ("content" in child ? stripHtml(String(child.content ?? "")) : ""))
            .filter(Boolean)
            .join("\n"),
        );
        break;
      case "columns3":
        parts.push(
          [...block.left, ...block.center, ...block.right]
            .map((child) => ("content" in child ? stripHtml(String(child.content ?? "")) : ""))
            .filter(Boolean)
            .join("\n"),
        );
        break;
      default:
        break;
    }
  }
  return parts.filter(Boolean).join("\n\n");
}

function stripHtml(value: string) {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function isEmailDocument(value: unknown): value is EmailDocument {
  if (!value || typeof value !== "object") return false;
  const doc = value as EmailDocument;
  return doc.version === 1 && Array.isArray(doc.blocks) && typeof doc.settings === "object";
}
