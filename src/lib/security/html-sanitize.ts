import DOMPurify from "isomorphic-dompurify";

/**
 * Sanitize HTML for in-app previews (campaign detail, designer canvas).
 * Outbound send HTML is still workspace-authored; this protects the MailFlow UI.
 */
export function sanitizePreviewHtml(html: string | null | undefined): string {
  if (!html?.trim()) return "";
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "input", "button", "link", "meta"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "onfocus", "onblur"],
    ALLOW_DATA_ATTR: false,
  });
}

/**
 * Sanitize a single rich-text fragment (e.g. designer text block).
 */
export function sanitizeRichTextHtml(html: string | null | undefined): string {
  if (!html?.trim()) return "";
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "a",
      "b",
      "strong",
      "i",
      "em",
      "u",
      "p",
      "br",
      "span",
      "ul",
      "ol",
      "li",
      "h1",
      "h2",
      "h3",
      "h4",
      "div",
    ],
    ALLOWED_ATTR: ["href", "target", "rel", "style", "class"],
    ALLOW_DATA_ATTR: false,
  });
}
