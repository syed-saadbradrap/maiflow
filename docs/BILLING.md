# Billing & subscriptions

## Plans

Configurable plans (seeded defaults): **Free**, **Starter**, **Growth**, **Pro**, **Business**.

Owners can edit at `/settings/plans`:

- Monthly / yearly price (cents)
- Contact, email, team, automation, and campaign limits
- Feature flags
- Stripe price IDs (`stripePriceIdMonthly`, `stripePriceIdYearly`)

## Stripe

Real Stripe server APIs power checkout, customer portal, webhooks, and subscription sync.

Required env:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`

Webhook endpoint: `POST /api/billing/webhook`

Without Stripe credentials, MailFlow **does not fake successful payments**. Paid checkout/portal return a configuration error. Free plan, local trials, usage meters, and entitlement enforcement still work.

Each plan needs Stripe Price IDs set before checkout for that plan/interval.

## Lifecycle

Dashboard: `/settings/billing`

- Checkout (Stripe Checkout Session)
- Upgrade / downgrade (subscription item update or checkout)
- Cancel (at period end) / renew
- Trial (local trial or Stripe `trial_period_days` when checking out)
- Invoice history (synced from Stripe invoice events)
- Payment + subscription status on `BillingAccount`

## Usage & entitlements

Tracked meters: contacts, monthly emails, campaigns created this month, active automations, team members.

- Warnings at ≥80% of a limit
- Hard blocks via `EntitlementError` (`PLAN_LIMIT`) when over limit
- Monthly reset via `resetMonthlyUsage` / period bounds

Enforced on contact create, campaign create, automation create/activate, and email send.
