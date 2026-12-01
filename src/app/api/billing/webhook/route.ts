import { NextResponse } from "next/server";
import { getStripe, getStripeWebhookSecret, isStripeConfigured } from "@/lib/billing/stripe";
import { handleStripeWebhookEvent } from "@/server/services/billing";
import { ConfigurationError, toErrorResponse } from "@/lib/errors";

export async function POST(request: Request) {
  try {
    if (!isStripeConfigured()) {
      throw new ConfigurationError(
        "Stripe is not configured. Webhooks cannot be processed without STRIPE_SECRET_KEY.",
      );
    }

    const signature = request.headers.get("stripe-signature");
    if (!signature) {
      return NextResponse.json({ error: "Missing stripe-signature header" }, { status: 400 });
    }

    const payload = await request.text();
    const stripe = getStripe();
    const event = stripe.webhooks.constructEvent(payload, signature, getStripeWebhookSecret());
    await handleStripeWebhookEvent(event);
    return NextResponse.json({ received: true });
  } catch (error) {
    const mapped = toErrorResponse(error);
    console.error("Stripe webhook error", error);
    return NextResponse.json(mapped.error, { status: mapped.status === 500 ? 400 : mapped.status });
  }
}
