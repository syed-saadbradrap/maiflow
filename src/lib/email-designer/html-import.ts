import { nanoid } from "nanoid";

import { createEmptyDocument } from "@/lib/email-designer/document";
import type { EmailBlock, EmailDocument } from "@/lib/email-designer/types";

const TEXT_BLOCK_STYLE = {
  align: "left" as const,
  fontSize: 16,
  lineHeight: 1.6,
  paddingTop: 8,
  paddingBottom: 8,
};

const BUTTON_BLOCK_STYLE = {
  align: "center" as const,
  paddingTop: 16,
  paddingBottom: 16,
  borderRadius: 6,
};

function newId() {
  return nanoid(10);
}

function getAttr(attrs: string, name: string): string {
  const re = new RegExp(
    `${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`,
    "i",
  );
  const match = attrs.match(re);
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? "").trim();
}

function stripWrapperHtml(html: string): string {
  let source = html.trim().replace(/<!DOCTYPE[^>]*>/i, "");
  const bodyMatch = source.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) return bodyMatch[1].trim();

  source = source
    .replace(/<html[^>]*>/i, "")
    .replace(/<\/html>/i, "")
    .replace(/<head[\s\S]*?<\/head>/i, "");
  source = source.replace(/<body[^>]*>/i, "").replace(/<\/body>/i, "");
  return source.trim();
}

function plainText(value: string): string {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function isEffectivelyEmpty(inner: string): boolean {
  const withoutBreaks = inner.replace(/<br\s*\/?>/gi, "");
  return !plainText(withoutBreaks);
}

function isButtonLikeAnchor(attrs: string): boolean {
  const style = getAttr(attrs, "style").toLowerCase();
  const cls = getAttr(attrs, "class").toLowerCase();
  if (cls.includes("button") || cls.includes("btn")) return true;
  if (/background(-color)?\s*:/.test(style)) return true;
  if (/display\s*:\s*inline-block/.test(style) && /padding/.test(style)) return true;
  return false;
}

function isSingleLinkParagraph(inner: string): boolean {
  const trimmed = inner.trim();
  const match = trimmed.match(/^<a\s+[^>]*>[\s\S]*?<\/a>\s*\.?\s*$/i);
  if (!match) return false;
  const rest = trimmed.replace(/<a\s+[^>]*>[\s\S]*?<\/a>/i, "").replace(/\./g, "").trim();
  return rest === "";
}

function createButtonBlock(label: string, href: string): EmailBlock {
  return {
    id: newId(),
    type: "button",
    label,
    href,
    buttonColor: "#059669",
    textColor: "#ffffff",
    style: BUTTON_BLOCK_STYLE,
  };
}

function createTextBlock(content: string): EmailBlock {
  return {
    id: newId(),
    type: "text",
    content,
    style: TEXT_BLOCK_STYLE,
  };
}

function createHeadingBlock(level: 1 | 2 | 3, content: string): EmailBlock {
  return {
    id: newId(),
    type: "heading",
    content,
    level,
    style: {
      align: "left",
      fontSize: level === 1 ? 32 : level === 2 ? 24 : 20,
      fontWeight: "700",
      paddingTop: 16,
      paddingBottom: 8,
    },
  };
}

function createHtmlBlock(content: string): EmailBlock {
  return {
    id: newId(),
    type: "html",
    content,
    style: { paddingTop: 0, paddingBottom: 0 },
  };
}

function blockFromParagraph(inner: string): EmailBlock | null {
  const trimmed = inner.trim();
  if (isEffectivelyEmpty(trimmed)) return null;

  const singleLink = trimmed.match(/^<a(\s[^>]*)>([\s\S]*?)<\/a>\s*\.?\s*$/i);
  if (singleLink && isSingleLinkParagraph(trimmed)) {
    const href = getAttr(singleLink[1], "href");
    const label = plainText(singleLink[2]);
    if (href && label) return createButtonBlock(label, href);
  }

  return createTextBlock(trimmed);
}

function blockFromAnchor(attrs: string, inner: string): EmailBlock | null {
  if (!isButtonLikeAnchor(attrs)) return null;
  const href = getAttr(attrs, "href");
  const label = plainText(inner);
  if (!href || !label) return null;
  return createButtonBlock(label, href);
}

function attrsFromElement(el: HTMLElement): string {
  const parts: string[] = [];
  if (el.getAttribute("href")) parts.push(`href="${el.getAttribute("href")}"`);
  if (el.getAttribute("class")) parts.push(`class="${el.getAttribute("class")}"`);
  if (el.getAttribute("style")) parts.push(`style="${el.getAttribute("style")}"`);
  return parts.join(" ");
}

function parseWithRegex(html: string): { blocks: EmailBlock[]; remainder: string } {
  const source = stripWrapperHtml(html);
  if (!source) return { blocks: [], remainder: "" };

  const blocks: EmailBlock[] = [];
  let cursor = 0;
  let remainder = "";

  const openTagRe = /<(h[1-3]|p|a|hr|img)(\s[^>]*)?(\/?)\s*>/gi;
  let match: RegExpExecArray | null;

  while ((match = openTagRe.exec(source)) !== null) {
    const leading = source.slice(cursor, match.index).trim();
    if (leading) remainder += (remainder ? "\n" : "") + leading;

    const tag = match[1].toLowerCase();
    const attrs = match[2] ?? "";
    const openLength = match[0].length;
    const start = match.index;

    if (tag === "hr") {
      blocks.push({
        id: newId(),
        type: "divider",
        color: "#e2e8f0",
        thickness: 1,
        style: { paddingTop: 16, paddingBottom: 16 },
      });
      cursor = start + openLength;
      openTagRe.lastIndex = cursor;
      continue;
    }

    if (tag === "img") {
      const src = getAttr(attrs, "src");
      if (src) {
        const widthAttr = getAttr(attrs, "width");
        const width = widthAttr ? Number.parseInt(widthAttr, 10) : 560;
        blocks.push({
          id: newId(),
          type: "image",
          src,
          alt: getAttr(attrs, "alt") || "Image",
          width: Number.isFinite(width) ? width : 560,
          style: { align: "center", paddingTop: 12, paddingBottom: 12 },
        });
      } else {
        remainder += source.slice(start, start + openLength);
      }
      cursor = start + openLength;
      openTagRe.lastIndex = cursor;
      continue;
    }

    if (tag === "a") {
      const closeIdx = source.toLowerCase().indexOf("</a>", start);
      if (closeIdx === -1) {
        remainder += source.slice(start, start + openLength);
        cursor = start + openLength;
        openTagRe.lastIndex = cursor;
        continue;
      }
      const inner = source.slice(start + openLength, closeIdx);
      const full = source.slice(start, closeIdx + 4);
      const block = blockFromAnchor(attrs, inner);
      if (block) blocks.push(block);
      else remainder += full;
      cursor = closeIdx + 4;
      openTagRe.lastIndex = cursor;
      continue;
    }

    const closeTag = `</${tag}>`;
    const closeIdx = source.toLowerCase().indexOf(closeTag, start + openLength);
    if (closeIdx === -1) {
      remainder += source.slice(start);
      cursor = source.length;
      break;
    }

    const inner = source.slice(start + openLength, closeIdx);
    const full = source.slice(start, closeIdx + closeTag.length);

    if (tag.startsWith("h")) {
      const level = Number(tag[1]) as 1 | 2 | 3;
      const content = plainText(inner);
      if (content) blocks.push(createHeadingBlock(level, content));
    } else if (tag === "p") {
      const block = blockFromParagraph(inner);
      if (block) blocks.push(block);
    } else {
      remainder += full;
    }

    cursor = closeIdx + closeTag.length;
    openTagRe.lastIndex = cursor;
  }

  const tail = source.slice(cursor).trim();
  if (tail) remainder += (remainder ? "\n" : "") + tail;

  return { blocks, remainder: remainder.trim() };
}

function parseWithDomParser(html: string): EmailBlock[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const root = doc.body;
  const blocks: EmailBlock[] = [];
  const unhandled: string[] = [];

  function visit(node: ChildNode) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent?.trim();
      if (text) unhandled.push(text);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === "h1" || tag === "h2" || tag === "h3") {
      const content = el.textContent?.trim();
      if (content) {
        blocks.push(createHeadingBlock(Number(tag[1]) as 1 | 2 | 3, content));
      }
      return;
    }

    if (tag === "p") {
      const block = blockFromParagraph(el.innerHTML);
      if (block) blocks.push(block);
      return;
    }

    if (tag === "img") {
      const src = el.getAttribute("src")?.trim();
      if (src) {
        const widthAttr = el.getAttribute("width");
        const width = widthAttr ? Number.parseInt(widthAttr, 10) : 560;
        blocks.push({
          id: newId(),
          type: "image",
          src,
          alt: el.getAttribute("alt")?.trim() || "Image",
          width: Number.isFinite(width) ? width : 560,
          style: { align: "center", paddingTop: 12, paddingBottom: 12 },
        });
      }
      return;
    }

    if (tag === "hr") {
      blocks.push({
        id: newId(),
        type: "divider",
        color: "#e2e8f0",
        thickness: 1,
        style: { paddingTop: 16, paddingBottom: 16 },
      });
      return;
    }

    if (tag === "a") {
      const block = blockFromAnchor(attrsFromElement(el), el.innerHTML);
      if (block) blocks.push(block);
      else unhandled.push(el.outerHTML);
      return;
    }

    // Email HTML is almost always table-based — walk cells instead of dumping
    // the whole table as one opaque HTML block.
    if (
      tag === "div" ||
      tag === "section" ||
      tag === "article" ||
      tag === "main" ||
      tag === "table" ||
      tag === "tbody" ||
      tag === "thead" ||
      tag === "tfoot" ||
      tag === "tr" ||
      tag === "td" ||
      tag === "th" ||
      tag === "center" ||
      tag === "font" ||
      tag === "span" ||
      tag === "strong" ||
      tag === "em" ||
      tag === "b" ||
      tag === "i" ||
      tag === "u"
    ) {
      // Plain text-only cells become paragraphs so they are visually editable.
      if ((tag === "td" || tag === "th" || tag === "div" || tag === "span" || tag === "font") &&
          !el.querySelector("p,h1,h2,h3,img,hr,table,a,ul,ol")) {
        const text = el.textContent?.trim();
        if (text) {
          blocks.push(createTextBlock(text));
          return;
        }
      }
      el.childNodes.forEach(visit);
      return;
    }

    if (tag === "br") return;

    unhandled.push(el.outerHTML);
  }

  root.childNodes.forEach(visit);

  if (blocks.length === 0 && html.trim()) {
    return [createHtmlBlock(html)];
  }
  if (unhandled.length) {
    blocks.push(createHtmlBlock(unhandled.join("\n")));
  }
  return blocks;
}

/**
 * Flatten common email-wrapper tags so the regex walker can see p/h/img inside tables.
 * Safe for both Node and browser (no DOM required).
 */
function flattenEmailWrappers(html: string): string {
  return stripWrapperHtml(html)
    .replace(/<\/?(?:table|tbody|thead|tfoot|tr|td|th|center|font|span)(?:\s[^>]*)?>/gi, "\n")
    .replace(/&nbsp;/gi, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseHtmlToBlocks(html: string): EmailBlock[] {
  const trimmed = html.trim();
  if (!trimmed) return [];

  if (typeof DOMParser !== "undefined") {
    try {
      const domBlocks = parseWithDomParser(trimmed);
      if (!(domBlocks.length === 1 && domBlocks[0]?.type === "html")) {
        return domBlocks;
      }
      // DOM kept a single html blob — try flattened regex before giving up.
    } catch {
      // fall back below
    }
  }

  const flattened = flattenEmailWrappers(trimmed);
  const { blocks, remainder } = parseWithRegex(flattened);
  if (blocks.length === 0) {
    // Last resort: split on blank lines into text blocks if it looks like plain content.
    const plainChunks = flattened
      .split(/\n+/)
      .map((line) => plainText(line))
      .filter(Boolean);
    if (plainChunks.length > 1) {
      return plainChunks.map((chunk) => createTextBlock(chunk));
    }
    return [createHtmlBlock(trimmed)];
  }
  if (remainder) {
    const leftover = plainText(remainder);
    if (leftover) blocks.push(createTextBlock(leftover));
  }
  return blocks;
}

export function isSingleHtmlBlockDocument(document: EmailDocument): boolean {
  return document.blocks.length === 1 && document.blocks[0]?.type === "html";
}

export function importHtmlToDocument(html: string): EmailDocument {
  const document = createEmptyDocument();
  document.blocks = parseHtmlToBlocks(html);
  return document;
}