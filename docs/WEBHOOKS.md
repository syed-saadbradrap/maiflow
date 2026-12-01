# Outbound webhooks

Configure endpoints at `/settings/webhooks`.

## Events

- `contact.created`
- `contact.updated`
- `contact.unsubscribed`
- `campaign.sent`
- `email.clicked`
- `email.bounced`

## Signature

Header: `X-MailFlow-Signature: t=<unix>,v1=<hex>`

Signed payload: `HMAC-SHA256(secret, "${t}.${rawBody}")`.

Reject timestamps outside a 5-minute skew.

## Delivery

- Delivery rows store payload, status, attempts, response code, errors
- Retries with exponential backoff (max 5 attempts)
- Worker queue: `outbound-webhook` (`npm run worker`)
- Inline delivery fallback when Redis/queue is unavailable
- Webhooks pause after repeated abandoned failures

Feature gated to plans that include `webhooks` (Growth+ by default).
