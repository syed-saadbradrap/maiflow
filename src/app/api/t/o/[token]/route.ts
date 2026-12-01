import { verifyTrackingToken } from "@/lib/crypto/secrets";
import { openPixelResponse, recordOpenEvent } from "@/server/services/tracking";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  // Always return a pixel so broken tokens don't leak information.
  try {
    const { token } = await context.params;
    const payload = verifyTrackingToken(token);
    if (payload?.kind === "open") {
      await recordOpenEvent({
        organizationId: payload.organizationId,
        campaignId: payload.campaignId,
        recipientId: payload.recipientId,
        contactId: payload.contactId,
        userAgent: request.headers.get("user-agent"),
        ipAddress:
          request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          request.headers.get("x-real-ip"),
      });
    }
  } catch (error) {
    console.error(error);
  }
  return openPixelResponse();
}
