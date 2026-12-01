# MailFlow API Documentation

Canonical REST reference lives in [`docs/API.md`](./docs/API.md). This file is the production entrypoint requested for release packaging.

## Overview

| Item | Value |
|---|---|
| Base path | `/api/v1` |
| Auth | API key (`Authorization: Bearer mf_live_...` or `X-Api-Key`) |
| Format | JSON |
| Tenancy | Implicit from the API key’s organization |
| Rate limit | `API_RATE_LIMIT_PER_MINUTE` (default 120) |

## Quick start

1. Dashboard → **Settings → API keys** → create key with needed scopes
2. Store the secret once (only shown at create/rotate)
3. Call:

```bash
curl -sS -H "Authorization: Bearer mf_live_YOUR_KEY" \
  "$NEXT_PUBLIC_APP_URL/api/v1/contacts?page=1&pageSize=20"
```

## Resources

| Resource | Endpoints |
|---|---|
| Contacts | `GET/POST /contacts`, `GET/PATCH/DELETE /contacts/:id` |
| Lists | `GET/POST /lists` |
| Tags | `GET/POST /tags` |
| Segments | `GET/POST /segments` |
| Campaigns | `GET/POST /campaigns` |

Permissions: `contacts:*`, `lists:*`, `tags:*`, `segments:*`, `campaigns:*` (read/write pairs).

## Errors

```json
{
  "error": {
    "message": "Human readable message",
    "code": "VALIDATION_ERROR"
  }
}
```

Common codes: `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `RATE_LIMITED`, `PLAN_LIMIT`.

## Outbound webhooks

Configure in **Settings → Webhooks**. Events include contact lifecycle, campaign sent, clicks, bounces, and complaints. Payloads are signed — see [`docs/WEBHOOKS.md`](./docs/WEBHOOKS.md).

## Related docs

- [`docs/API.md`](./docs/API.md) — endpoint details
- [`docs/WEBHOOKS.md`](./docs/WEBHOOKS.md) — signature verification
- [`docs/BILLING.md`](./docs/BILLING.md) — entitlements affecting API usage
- [`SECURITY.md`](./SECURITY.md) — API key storage and rate limiting
