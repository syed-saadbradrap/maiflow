import { createHmac, timingSafeEqual } from "node:crypto";

export function signWebhookPayload(secret: string, timestamp: number, body: string) {
  const payload = `${timestamp}.${body}`;
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function buildWebhookSignatureHeader(secret: string, body: string, timestamp = Math.floor(Date.now() / 1000)) {
  const signature = signWebhookPayload(secret, timestamp, body);
  return {
    timestamp,
    header: `t=${timestamp},v1=${signature}`,
  };
}

export function verifyWebhookSignature(params: {
  secret: string;
  body: string;
  header: string;
  toleranceSeconds?: number;
}) {
  const tolerance = params.toleranceSeconds ?? 300;
  const parts = Object.fromEntries(
    params.header.split(",").map((part) => {
      const [key, value] = part.split("=");
      return [key, value];
    }),
  );
  const timestamp = Number(parts.t);
  const signature = parts.v1;
  if (!timestamp || !signature) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - timestamp) > tolerance) return false;

  const expected = signWebhookPayload(params.secret, timestamp, params.body);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
