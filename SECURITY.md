# MailFlow Security

## Threat model (summary)

MailFlow is a multi-tenant email marketing SaaS. Highest risks:

- Cross-tenant data access
- Unauthorized campaign sends / plan tampering
- Token forging (unsubscribe, tracking, confirmation)
- SSRF via outbound webhooks
- Credential leakage in logs
- Abuse of public signup / unsubscribe endpoints

## Controls implemented

### Authentication & sessions

- Better Auth email/password with email verification required
- Password reset + verification flows
- Session cookies (7-day expiry, rolling update)
- Built-in Better Auth rate limiting
- Suspended users/organizations blocked from dashboard access

### Authorization & tenancy

- Workspace resolved from session membership (`requireWorkspace`) — clients cannot choose arbitrary `orgId`
- Role checks (`owner` / `admin` / `member`) on mutating server actions
- Platform admin roles (`support` / `admin` / `super_admin`) gated separately under `/admin`
- **Plan catalog mutations are platform-admin only** (tenant owners cannot edit global prices/limits)

### API security

- API keys hashed at rest (SHA-256), shown once
- Permission scopes + expiry + revocation
- Per-key rate limiting (Redis; fails closed in production)

### Secrets

- Provider/webhook secrets encrypted with AES-256-GCM
- Unsubscribe / tracking / confirmation tokens use HMAC-SHA256 + `timingSafeEqual`
- Password reset / verification URLs are not written to structured logs by default

### Webhooks

- Stripe inbound: signature verification via `constructEvent`
- Outbound: HMAC signature headers for consumers
- Outbound URL policy blocks private/link-local destinations
- SES bounce/complaint ingress: `POST /api/webhooks/ses` (optional shared token)

### Uploads

- Size + MIME allowlist
- Workspace-scoped storage keys
- Prefer private/signed storage in production (`BLOB_READ_WRITE_TOKEN`)

### Compliance send path

- Unsubscribed / bounced / complained / suppressed contacts excluded from audience + re-checked pre-send
- List-Unsubscribe headers + footer links
- Hard bounces / complaints suppress contacts when SES events are ingested

## Production requirements

1. Strong unique `BETTER_AUTH_SECRET` (≥32 chars)
2. `NODE_ENV=production` (enables rate-limit fail-closed)
3. Redis highly available (auth/API limits + queues)
4. TLS everywhere; correct `NEXT_PUBLIC_APP_URL`
5. Restrict `/admin` via `PLATFORM_ADMIN_EMAILS` + least privilege
6. Set `SES_WEBHOOK_TOKEN` and/or network-restrict SNS → app
7. Never enable `LOG_AUTH_LINKS` in production
8. Keep `ENABLE_EMAIL_SENDING=false` until domain authentication is verified

## Known residual risks

| Risk | Severity | Status |
|---|---|---|
| Campaign HTML preview uses unsanitized `dangerouslySetInnerHTML` (workspace XSS between members) | High | Mitigate with DOMPurify / CSP in a follow-up |
| Designer text blocks render HTML | High | Same |
| Unsubscribe via GET (email client one-click tradeoff) | Medium | Industry-common; rate-limit + strong HMAC |
| SNS signature cryptographic verification not fully implemented | Medium | Use token + AWS IP allowlist until SNS cert verification lands |
| OAuth integration credentials optional / incomplete exchanges | Medium | Documented; disable unused integrations |
| Local file uploads without magic-byte sniffing | Medium | MIME allowlist + size cap present |

## Incident response basics

1. Rotate `BETTER_AUTH_SECRET` / `EMAIL_SECRETS_KEY` / API keys / webhook secrets
2. Suspend affected users/orgs from platform admin
3. Pause campaigns and outbound webhooks
4. Preserve Postgres + Redis backups and app logs
5. Revoke Stripe / SES credentials if compromised

## Reporting

Report security issues privately to the platform operators. Do not file public issues with exploit details.
