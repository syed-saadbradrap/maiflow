import { ValidationError } from "@/lib/errors";

/**
 * CAPTCHA integration point (Cloudflare Turnstile / hCaptcha-ready).
 * When CAPTCHA_SECRET (or TURNSTILE_SECRET_KEY) is unset, verification is skipped.
 */
export async function verifyCaptchaToken(params: {
  token?: string | null;
  remoteIp?: string | null;
  required: boolean;
}) {
  const secret = process.env.CAPTCHA_SECRET || process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (params.required && process.env.CAPTCHA_REQUIRED === "true") {
      throw new ValidationError("CAPTCHA is required but not configured");
    }
    return { skipped: true as const, ok: true as const };
  }

  if (!params.token) {
    throw new ValidationError("CAPTCHA token is required");
  }

  const endpoint =
    process.env.CAPTCHA_VERIFY_URL ||
    "https://challenges.cloudflare.com/turnstile/v0/siteverify";

  const body = new URLSearchParams({
    secret,
    response: params.token,
  });
  if (params.remoteIp) body.set("remoteip", params.remoteIp);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = (await response.json()) as { success?: boolean };
  if (!json.success) {
    throw new ValidationError("CAPTCHA verification failed");
  }
  return { skipped: false as const, ok: true as const };
}
