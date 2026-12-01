import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError, toErrorResponse } from "@/lib/errors";
import { publicSignupSubmitSchema } from "@/lib/validations/signup-forms";
import { submitSignupForm } from "@/server/services/signup-forms";

function clientIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    null
  );
}

export async function POST(
  request: Request,
  context: { params: Promise<{ formId: string }> },
) {
  try {
    const { formId } = await context.params;
    const contentType = request.headers.get("content-type") || "";
    let raw: unknown;

    if (contentType.includes("application/json")) {
      raw = await request.json();
    } else {
      const form = await request.formData();
      const customFields: Record<string, unknown> = {};
      for (const [key, value] of form.entries()) {
        if (key.startsWith("custom.")) {
          customFields[key.slice("custom.".length)] = String(value);
        }
      }
      raw = {
        email: String(form.get("email") ?? ""),
        firstName: form.get("firstName") ? String(form.get("firstName")) : null,
        lastName: form.get("lastName") ? String(form.get("lastName")) : null,
        phone: form.get("phone") ? String(form.get("phone")) : null,
        consent: form.get("consent") === "true" || form.get("consent") === "on",
        website: form.get("website") ? String(form.get("website")) : null,
        captchaToken: form.get("captchaToken") ? String(form.get("captchaToken")) : null,
        landingPageId: form.get("landingPageId") ? String(form.get("landingPageId")) : null,
        customFields,
      };
    }

    const input = publicSignupSubmitSchema.parse(raw);
    const result = await submitSignupForm({
      formId,
      ...input,
      ipAddress: clientIp(request),
      userAgent: request.headers.get("user-agent"),
    });

    if (!contentType.includes("application/json") && result.redirectUrl) {
      return NextResponse.redirect(result.redirectUrl, { status: 303 });
    }

    if (!contentType.includes("application/json")) {
      const html = `<!doctype html><html><body style="font-family:Georgia,serif;padding:40px;"><h1>${escapeHtml(result.thankYouMessage)}</h1><p>You can close this window.</p></body></html>`;
      return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
    }

    return NextResponse.json({ ok: true, data: result });
  } catch (error) {
    if (error instanceof AppError) {
      const payload = toErrorResponse(error);
      return NextResponse.json(payload, { status: error.statusCode });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: { message: "Invalid form submission", code: "VALIDATION_ERROR", details: error.flatten() } },
        { status: 400 },
      );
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
