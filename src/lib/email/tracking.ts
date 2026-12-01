import { createHash } from "node:crypto";
import { signTrackingToken } from "@/lib/crypto/secrets";

function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}

function isTrackableHref(href: string) {
  const value = href.trim();
  if (!value) return false;
  if (value.startsWith("#")) return false;
  if (value.startsWith("mailto:")) return false;
  if (value.startsWith("tel:")) return false;
  if (value.includes("/api/unsubscribe")) return false;
  if (value.includes("/api/t/")) return false;
  if (value.includes("{{")) return false;
  return /^https?:\/\//i.test(value) || value.startsWith("/");
}

export function linkFingerprint(url: string) {
  return createHash("sha256").update(url).digest("hex").slice(0, 16);
}

/**
 * Rewrites http(s) links to signed click redirects and appends an open-tracking pixel.
 * Tracking tokens intentionally omit email addresses.
 */
export function injectEmailTracking(params: {
  html: string;
  organizationId: string;
  campaignId: string;
  recipientId: string;
  contactId?: string | null;
  enabled?: boolean;
}) {
  if (params.enabled === false) {
    return { html: params.html, links: [] as Array<{ id: string; url: string }> };
  }

  const links = new Map<string, { id: string; url: string }>();

  const withClicks = params.html.replace(
    /(<a\b[^>]*\bhref\s*=\s*)(["'])([^"']+)\2/gi,
    (match, prefix: string, quote: string, href: string) => {
      if (!isTrackableHref(href)) return match;
      const id = linkFingerprint(href);
      links.set(id, { id, url: href });
      const token = signTrackingToken({
        organizationId: params.organizationId,
        campaignId: params.campaignId,
        recipientId: params.recipientId,
        contactId: params.contactId,
        kind: "click",
        linkId: id,
        url: href,
      });
      const tracked = `${appUrl()}/api/t/c/${token}`;
      return `${prefix}${quote}${tracked}${quote}`;
    },
  );

  const openToken = signTrackingToken({
    organizationId: params.organizationId,
    campaignId: params.campaignId,
    recipientId: params.recipientId,
    contactId: params.contactId,
    kind: "open",
  });
  const pixel = `<img src="${appUrl()}/api/t/o/${openToken}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;" />`;

  const html = withClicks.includes("</body>")
    ? withClicks.replace("</body>", `${pixel}</body>`)
    : `${withClicks}${pixel}`;

  return { html, links: [...links.values()] };
}
