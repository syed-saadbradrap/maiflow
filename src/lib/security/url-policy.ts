import { ValidationError } from "@/lib/errors";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
]);

function isPrivateIpv4(hostname: string) {
  const parts = hostname.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function isPrivateIpv6(hostname: string) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return (
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80")
  );
}

/**
 * Validate outbound webhook destinations to reduce SSRF risk.
 * Allows https anywhere that is not a private/link-local host, plus http://localhost for local dev.
 */
export function assertSafeOutboundWebhookUrl(rawUrl: string) {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ValidationError("Invalid webhook URL");
  }

  const hostname = parsed.hostname.toLowerCase();
  const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1";

  if (parsed.protocol === "http:") {
    if (!isLocalhost) {
      throw new ValidationError("Webhook URL must use https (or http://localhost for development)");
    }
  } else if (parsed.protocol !== "https:") {
    throw new ValidationError("Webhook URL must use https");
  }

  if (parsed.username || parsed.password) {
    throw new ValidationError("Webhook URL must not include credentials");
  }

  if (!isLocalhost) {
    if (BLOCKED_HOSTNAMES.has(hostname)) {
      throw new ValidationError("Webhook URL host is not allowed");
    }
    if (isPrivateIpv4(hostname) || isPrivateIpv6(hostname)) {
      throw new ValidationError("Webhook URL must not target private or link-local addresses");
    }
  }

  return parsed.toString();
}

/**
 * Only allow relative app paths or same-origin absolute URLs for post-signup redirects.
 */
export function sanitizePublicRedirectUrl(rawUrl: string | null | undefined, appUrl: string) {
  if (!rawUrl) return null;
  const value = rawUrl.trim();
  if (!value) return null;

  if (value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }

  try {
    const target = new URL(value);
    const app = new URL(appUrl);
    if (target.origin === app.origin) {
      return target.toString();
    }
  } catch {
    return null;
  }

  return null;
}
