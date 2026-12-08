import createDOMPurify from "dompurify";

type PurifyLike = {
  sanitize: (html: string, config?: Record<string, unknown>) => string;
};

/**
 * Browser DOMPurify when `window` exists. Avoid isomorphic-dompurify/jsdom on
 * Vercel — it breaks with ERR_REQUIRE_ESM in the serverless bundle.
 */
function getBrowserPurify(): PurifyLike | null {
  if (typeof window === "undefined") return null;
  try {
    return createDOMPurify(window) as unknown as PurifyLike;
  } catch {
    return null;
  }
}

/** Conservative fallback for SSR / Node (no jsdom). */
function fallbackSanitize(html: string, mode: "preview" | "rich") {
  let clean = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<\/?iframe\b[^>]*>/gi, "")
    .replace(/<\/?object\b[^>]*>/gi, "")
    .replace(/<\/?embed\b[^>]*>/gi, "")
    .replace(/<\/?form\b[^>]*>/gi, "")
    .replace(/<input\b[^>]*>/gi, "")
    .replace(/<\/?button\b[^>]*>/gi, "")
    .replace(/<link\b[^>]*>/gi, "")
    .replace(/<meta\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");

  if (mode === "rich") {
    // Drop tags outside a small allow-list by neutralizing unknown open/close tags.
    clean = clean.replace(
      /<\/?(?!\/?(?:a|b|strong|i|em|u|p|br|span|ul|ol|li|h1|h2|h3|h4|div)\b)[a-z0-9:-]+\b[^>]*>/gi,
      "",
    );
  }
  return clean;
}

/**
 * Sanitize HTML for in-app previews (campaign detail, designer canvas, import wizard).
 * Outbound send HTML is still workspace-authored; this protects the MailFlow UI.
 */
export function sanitizePreviewHtml(html: string | null | undefined): string {
  if (!html?.trim()) return "";
  const purify = getBrowserPurify();
  if (!purify) return fallbackSanitize(html, "preview");
  return purify.sanitize(html, {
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
  const purify = getBrowserPurify();
  if (!purify) return fallbackSanitize(html, "rich");
  return purify.sanitize(html, {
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
