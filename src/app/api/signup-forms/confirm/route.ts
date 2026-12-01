import { NextResponse } from "next/server";
import { AppError, toErrorResponse } from "@/lib/errors";
import { confirmSignupSubscription } from "@/server/services/signup-forms";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const token = url.searchParams.get("token");
    if (!token) {
      return NextResponse.json(
        { error: { message: "Missing confirmation token", code: "VALIDATION_ERROR" } },
        { status: 400 },
      );
    }
    const result = await confirmSignupSubscription(token);
    const message = result.alreadyConfirmed
      ? "Your subscription was already confirmed."
      : result.thankYouMessage || "Your subscription is confirmed. Thank you!";
    const html = `<!doctype html><html><body style="font-family:Georgia,serif;padding:48px;background:#f8fafc;color:#0f172a;"><main style="max-width:560px;margin:0 auto;background:white;padding:32px;border-radius:16px;border:1px solid #e2e8f0;"><h1 style="margin:0 0 12px;">Subscription confirmed</h1><p>${escapeHtml(message)}</p></main></body></html>`;
    return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
  } catch (error) {
    if (error instanceof AppError) {
      const payload = toErrorResponse(error);
      return NextResponse.json(payload, { status: error.statusCode });
    }
    console.error(error);
    return NextResponse.json(
      { error: { message: "Unexpected error", code: "INTERNAL_ERROR" } },
      { status: 500 },
    );
  }
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
