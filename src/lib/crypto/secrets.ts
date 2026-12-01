import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

function requireAuthSecret() {
  const secret = process.env.BETTER_AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("BETTER_AUTH_SECRET must be set to at least 32 characters in production");
    }
    // Deterministic local/test fallback — never used when a real secret is configured.
    return "mailflow-dev-secret-key-do-not-use-in-production";
  }
  return secret;
}

function getEncryptionKey() {
  const raw = process.env.EMAIL_SECRETS_KEY?.trim() || requireAuthSecret();
  return createHash("sha256").update(raw).digest();
}

function signPayload(prefix: string, body: string) {
  return createHmac("sha256", requireAuthSecret())
    .update(`${prefix}${body}`)
    .digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Encrypt provider secrets for server-side storage.
 * Format: v1:<iv_b64>:<tag_b64>:<cipher_b64>
 */
export function encryptSecret(plaintext: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(payload: string) {
  const [version, ivB64, tagB64, dataB64] = payload.split(":");
  if (version !== "v1" || !ivB64 || !tagB64 || !dataB64) {
    throw new Error("Invalid encrypted secret payload");
  }
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function signUnsubscribeToken(payload: { organizationId: string; contactId: string; email: string }) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = signPayload("unsub.", body);
  return `${body}.${sig}`;
}

export function verifyUnsubscribeToken(token: string) {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = signPayload("unsub.", body);
  if (!safeEqual(expected, sig)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      organizationId: string;
      contactId: string;
      email: string;
    };
  } catch {
    return null;
  }
}

export function signConfirmSubscriptionToken(payload: {
  organizationId: string;
  contactId: string;
  formId: string;
  submissionId: string;
  email: string;
}) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = signPayload("confirm.", body);
  return `${body}.${sig}`;
}

export type TrackingTokenPayload = {
  organizationId: string;
  campaignId: string;
  recipientId: string;
  contactId?: string | null;
  kind: "open" | "click";
  linkId?: string | null;
  url?: string | null;
};

export function signTrackingToken(payload: TrackingTokenPayload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = signPayload("track.", body);
  return `${body}.${sig}`;
}

export function verifyTrackingToken(token: string): TrackingTokenPayload | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = signPayload("track.", body);
  if (!safeEqual(expected, sig)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TrackingTokenPayload;
  } catch {
    return null;
  }
}

export function hashIpAddress(ip: string | null | undefined) {
  if (!ip) return null;
  return createHmac("sha256", requireAuthSecret()).update(`ip.${ip}`).digest("hex").slice(0, 32);
}

export function verifyConfirmSubscriptionToken(token: string) {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = signPayload("confirm.", body);
  if (!safeEqual(expected, sig)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      organizationId: string;
      contactId: string;
      formId: string;
      submissionId: string;
      email: string;
    };
  } catch {
    return null;
  }
}
