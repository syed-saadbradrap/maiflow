import { NextResponse } from "next/server";
import { verifyTrackingToken } from "@/lib/crypto/secrets";
import { recordClickEvent } from "@/server/services/tracking";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const payload = verifyTrackingToken(token);
    if (!payload || payload.kind !== "click" || !payload.url) {
      return NextResponse.redirect(new URL("/", request.url), { status: 302 });
    }

    const result = await recordClickEvent({
      organizationId: payload.organizationId,
      campaignId: payload.campaignId,
      recipientId: payload.recipientId,
      contactId: payload.contactId,
      url: payload.url,
      linkId: payload.linkId,
      userAgent: request.headers.get("user-agent"),
      ipAddress:
        request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
        request.headers.get("x-real-ip"),
    });

    return NextResponse.redirect(result.redirectUrl || payload.url, { status: 302 });
  } catch (error) {
    console.error(error);
    return NextResponse.redirect(new URL("/", request.url), { status: 302 });
  }
}
