import { NextResponse } from "next/server";
import { createLogger } from "@/lib/logger";
import { handleSesSnsPayload } from "@/server/services/ses-events";

const log = createLogger("api.webhooks.ses");

/**
 * Amazon SES → SNS → HTTPS endpoint for bounce/complaint ingestion.
 *
 * Production hardening:
 * - Restrict network access to SNS IP ranges or put behind a verified proxy.
 * - Optionally set SES_WEBHOOK_TOKEN and require `x-mailflow-ses-token` header.
 * - Confirm the SNS subscription in AWS (or set SES_SNS_AUTO_CONFIRM=true carefully).
 */
export async function POST(request: Request) {
  try {
    const expectedToken = process.env.SES_WEBHOOK_TOKEN?.trim();
    if (expectedToken) {
      const provided = request.headers.get("x-mailflow-ses-token");
      if (provided !== expectedToken) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const rawBody = await request.text();
    const result = await handleSesSnsPayload(rawBody);
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    log.error({ err: error }, "Failed to process SES webhook");
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
