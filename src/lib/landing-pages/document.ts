import { nanoid } from "nanoid";
import type {
  LandingBlock,
  LandingBlockType,
  LandingPageDocument,
} from "@/lib/landing-pages/types";
import { DEFAULT_LANDING_SETTINGS } from "@/lib/landing-pages/types";

export function createLandingBlock(type: LandingBlockType): LandingBlock {
  const id = nanoid(8);
  switch (type) {
    case "heading":
      return { id, type, content: "Grow your audience", level: 1, align: "center" };
    case "text":
      return {
        id,
        type,
        content: "Join thousands of marketers who trust MailFlow for email that converts.",
        align: "center",
      };
    case "image":
      return { id, type, src: "", alt: "Hero image", width: 720 };
    case "button":
      return {
        id,
        type,
        label: "Get started",
        href: "#signup",
        align: "center",
        backgroundColor: "#059669",
        textColor: "#ffffff",
      };
    case "signup_form":
      return { id, type, formId: null, heading: "Subscribe" };
    case "columns":
      return {
        id,
        type,
        left: "Fast campaigns",
        right: "Smart automations",
      };
    case "testimonials":
      return {
        id,
        type,
        items: [
          { quote: "MailFlow doubled our open rates.", author: "Jordan Lee" },
          { quote: "The simplest email stack we've used.", author: "Sam Patel" },
        ],
      };
    case "features":
      return {
        id,
        type,
        items: [
          { title: "Beautiful forms", description: "Capture subscribers with branded signup forms." },
          { title: "Landing pages", description: "Publish conversion pages in minutes." },
          { title: "Automations", description: "Nurture every new lead automatically." },
        ],
      };
    case "divider":
      return { id, type, color: "#e2e8f0" };
    case "footer":
      return { id, type, content: "© MailFlow. All rights reserved." };
  }
}

export function createEmptyLandingDocument(): LandingPageDocument {
  return {
    version: 1,
    settings: { ...DEFAULT_LANDING_SETTINGS },
    blocks: [
      createLandingBlock("heading"),
      createLandingBlock("text"),
      createLandingBlock("features"),
      createLandingBlock("signup_form"),
      createLandingBlock("footer"),
    ],
  };
}

export function isLandingPageDocument(value: unknown): value is LandingPageDocument {
  if (!value || typeof value !== "object") return false;
  const doc = value as LandingPageDocument;
  return doc.version === 1 && Array.isArray(doc.blocks) && typeof doc.settings === "object";
}

export function validateLandingPageDocument(doc: LandingPageDocument): string[] {
  const errors: string[] = [];
  if (!doc.blocks.length) errors.push("Add at least one block");
  for (const block of doc.blocks) {
    if (block.type === "heading" && !block.content.trim()) errors.push("Heading cannot be empty");
    if (block.type === "button" && !block.label.trim()) errors.push("Button needs a label");
  }
  return errors;
}

export function moveLandingBlock(blocks: LandingBlock[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= blocks.length || to >= blocks.length) return blocks;
  const next = [...blocks];
  const [item] = next.splice(from, 1);
  if (!item) return blocks;
  next.splice(to, 0, item);
  return next;
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "page";
}
