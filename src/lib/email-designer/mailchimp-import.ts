/**
 * Parse Mailchimp-style HTML / ZIP template exports into importable email HTML.
 * Supports exported .html/.htm files and ZIP packs that include HTML + image assets.
 */

export type ParsedTemplateFile = {
  /** Stable key for UI selection (path within upload). */
  key: string;
  /** Suggested template name. */
  name: string;
  /** Optional subject from <title> / meta. */
  subject: string | null;
  /** Preview / preheader text when present. */
  previewText: string | null;
  /** Cleaned HTML ready for the designer. */
  html: string;
  /** Relative image paths referenced in this HTML (ZIP only). */
  imageRefs: string[];
};

export type ExtractedArchiveImage = {
  path: string;
  fileName: string;
  mimeType: string;
  body: Buffer;
};

export type ArchiveExtraction = {
  templates: ParsedTemplateFile[];
  images: ExtractedArchiveImage[];
};

const HTML_EXT = /\.(html?|htm)$/i;
const IMAGE_EXT = /\.(jpe?g|png|gif|webp)$/i;
const SKIP_PATH = /(^|\/)(__MACOSX|\.DS_Store)(\/|$)/i;

const MAILCHIMP_MERGE_MAP: Record<string, string> = {
  FNAME: "{{first_name}}",
  LNAME: "{{last_name}}",
  EMAIL: "{{email}}",
  COMPANY: "{{company}}",
  "LIST:COMPANY": "{{company}}",
  "LIST:NAME": "{{company}}",
  UNSUB: "{{unsubscribe_url}}",
  UNSUBSCRIBE: "{{unsubscribe_url}}",
  UPDATE_PROFILE: "{{unsubscribe_url}}",
  "HTML:UNSUBSCRIBE": "{{unsubscribe_url}}",
  "MC_PREVIEW_TEXT": "{{preview_text}}",
};

function basename(path: string) {
  const parts = path.replace(/\\/g, "/").split("/");
  return parts[parts.length - 1] || path;
}

function dirname(path: string) {
  const normalized = path.replace(/\\/g, "/");
  const idx = normalized.lastIndexOf("/");
  return idx >= 0 ? normalized.slice(0, idx) : "";
}

function joinPath(baseDir: string, relative: string) {
  const cleaned = relative.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!baseDir) return cleaned;
  const stack = baseDir.split("/").filter(Boolean);
  for (const part of cleaned.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

export function guessMimeFromFileName(fileName: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

export function nameFromFileName(fileName: string) {
  return basename(fileName)
    .replace(/\.(html?|htm|zip)$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160) || "Imported template";
}

export function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return null;
  const title = match[1].replace(/\s+/g, " ").trim();
  return title ? title.slice(0, 200) : null;
}

export function extractPreviewText(html: string): string | null {
  const meta =
    html.match(
      /<meta[^>]+name=["'](?:preview|description|twitter:description)["'][^>]+content=["']([^"']+)["']/i,
    ) ||
    html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["'](?:preview|description|twitter:description)["']/i,
    );
  if (meta?.[1]) return meta[1].replace(/\s+/g, " ").trim().slice(0, 250);

  const mcPreview = html.match(/\*\|MC_PREVIEW_TEXT\|\*/i);
  if (mcPreview) return null;

  const preheader = html.match(
    /(?:preheader|preview[_\s-]?text)[^>]*>[\s\S]*?([A-Za-z0-9][^<]{8,180})/i,
  );
  if (preheader?.[1]) return preheader[1].replace(/\s+/g, " ").trim().slice(0, 250);
  return null;
}

/** Convert common Mailchimp *|MERGE|* tags to MailFlow {{tokens}}. */
export function convertMailchimpMergeTags(html: string) {
  return html.replace(/\*\|([A-Z0-9:_-]+)\|\*/gi, (full, rawKey: string) => {
    const key = rawKey.toUpperCase();
    if (MAILCHIMP_MERGE_MAP[key]) return MAILCHIMP_MERGE_MAP[key];
    // *|FNAME|fallback|* style is rare in raw HTML exports; keep unknown tags readable.
    const safe = key.toLowerCase().replace(/[^a-z0-9_]+/g, "_");
    return `{{${safe}}}`;
  });
}

/** Strip Mailchimp editor attributes while keeping the markup usable. */
export function stripMailchimpEditorAttrs(html: string) {
  return html
    .replace(/\s+mc:(?:edit|hideable|repeatable|variant)=["'][^"']*["']/gi, "")
    .replace(/\s+data-mc-[a-z0-9_-]+=["'][^"']*["']/gi, "")
    .replace(/<!--\s*\[if\s+!mso\][\s\S]*?<!\[endif\]\s*-->/gi, (block) => {
      // Keep MSO conditionals (email client compatibility); only drop empty shells.
      return block.includes("<") ? block : "";
    });
}

export function collectRelativeImageRefs(html: string, htmlPath = "") {
  const refs = new Set<string>();
  const baseDir = dirname(htmlPath);
  const re = /(?:src|background)=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    const raw = match[1].trim();
    if (!raw || /^(https?:|data:|cid:|mailto:|#)/i.test(raw)) continue;
    const path = joinPath(baseDir, raw.split("?")[0].split("#")[0]);
    if (IMAGE_EXT.test(path)) refs.add(path.replace(/\\/g, "/"));
  }
  return Array.from(refs);
}

export function rewriteRelativeImageUrls(
  html: string,
  htmlPath: string,
  urlByPath: Map<string, string>,
) {
  const baseDir = dirname(htmlPath);
  return html.replace(/(src|background)=["']([^"']+)["']/gi, (full, attr: string, raw: string) => {
    const value = raw.trim();
    if (!value || /^(https?:|data:|cid:|mailto:|#)/i.test(value)) return full;
    const path = joinPath(baseDir, value.split("?")[0].split("#")[0]).replace(/\\/g, "/");
    const mapped =
      urlByPath.get(path) ||
      urlByPath.get(path.toLowerCase()) ||
      urlByPath.get(basename(path)) ||
      urlByPath.get(basename(path).toLowerCase());
    if (!mapped) return full;
    return `${attr}="${mapped}"`;
  });
}

export function prepareImportedHtml(rawHtml: string) {
  let html = rawHtml.replace(/^\uFEFF/, "").trim();
  if (!html) throw new Error("HTML file is empty");
  html = stripMailchimpEditorAttrs(html);
  html = convertMailchimpMergeTags(html);
  // If export is a fragment, wrap lightly so previews still render.
  if (!/<html[\s>]/i.test(html) && !/<body[\s>]/i.test(html)) {
    html = `<!DOCTYPE html><html><head><meta charset="utf-8" /></head><body>${html}</body></html>`;
  }
  return html;
}

export function parseHtmlTemplate(params: {
  key: string;
  fileName: string;
  html: string;
}): ParsedTemplateFile {
  const prepared = prepareImportedHtml(params.html);
  const title = extractTitle(prepared);
  const name = (title && title.length >= 2 ? title : nameFromFileName(params.fileName)).slice(0, 160);
  return {
    key: params.key,
    name,
    subject: title,
    previewText: extractPreviewText(params.html),
    html: prepared,
    imageRefs: collectRelativeImageRefs(prepared, params.key),
  };
}

export function isHtmlFileName(name: string) {
  return HTML_EXT.test(name) && !SKIP_PATH.test(name);
}

export function isImageFileName(name: string) {
  return IMAGE_EXT.test(name) && !SKIP_PATH.test(name);
}

export function shouldSkipArchivePath(path: string) {
  return SKIP_PATH.test(path) || path.endsWith("/");
}

/**
 * Parse a ZIP buffer (Mailchimp / generic email template pack).
 * Uses dynamic import so unit tests can exercise HTML helpers without loading JSZip.
 */
export async function extractTemplatesFromZip(buffer: Buffer): Promise<ArchiveExtraction> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(buffer);
  const templates: ParsedTemplateFile[] = [];
  const images: ExtractedArchiveImage[] = [];

  const entries = Object.keys(zip.files).sort();
  for (const path of entries) {
    const entry = zip.files[path];
    if (!entry || entry.dir || shouldSkipArchivePath(path)) continue;
    const normalized = path.replace(/\\/g, "/");

    if (isImageFileName(normalized)) {
      const body = Buffer.from(await entry.async("uint8array"));
      images.push({
        path: normalized,
        fileName: basename(normalized),
        mimeType: guessMimeFromFileName(normalized),
        body,
      });
      continue;
    }

    if (isHtmlFileName(normalized)) {
      const html = await entry.async("string");
      templates.push(
        parseHtmlTemplate({
          key: normalized,
          fileName: basename(normalized),
          html,
        }),
      );
    }
  }

  if (templates.length === 0) {
    throw new Error("No HTML templates found in ZIP. Export HTML or a ZIP that contains .html files.");
  }

  return { templates, images };
}

export function uniqueTemplateName(base: string, used: Set<string>) {
  const name = base.slice(0, 160) || "Imported template";
  if (!used.has(name.toLowerCase())) {
    used.add(name.toLowerCase());
    return name;
  }
  for (let i = 2; i < 1000; i++) {
    const suffix = ` (${i})`;
    const candidate = `${name.slice(0, Math.max(1, 160 - suffix.length))}${suffix}`;
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      return candidate;
    }
  }
  const fallback = `${name.slice(0, 140)} ${Date.now()}`;
  used.add(fallback.toLowerCase());
  return fallback;
}
