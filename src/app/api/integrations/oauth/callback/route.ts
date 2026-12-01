import { NextResponse } from "next/server";
import { completeIntegrationOAuth } from "@/server/services/integrations";
import { appBaseUrl } from "@/lib/billing/stripe";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const base = appBaseUrl();

  if (error) {
    return NextResponse.redirect(
      `${base}/integrations?oauth=error&message=${encodeURIComponent(error)}`,
    );
  }
  if (!code || !state) {
    return NextResponse.redirect(`${base}/integrations?oauth=error&message=missing_code_or_state`);
  }

  try {
    await completeIntegrationOAuth({ code, state });
    return NextResponse.redirect(`${base}/integrations?oauth=success`);
  } catch (err) {
    const message = err instanceof Error ? err.message : "oauth_failed";
    return NextResponse.redirect(
      `${base}/integrations?oauth=error&message=${encodeURIComponent(message)}`,
    );
  }
}
