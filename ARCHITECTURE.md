# MailFlow Architecture

## Goals

MailFlow is a multi-tenant email marketing SaaS. Every customer organization must have isolated:

- Contacts, lists, tags, segments
- Campaigns, templates, automations
- Signup forms, landing pages
- Reports, integrations, settings, billing
- Audit history

## High-level system

```
Browser
  └─ Next.js App Router (UI + Server Actions + Route Handlers)
       ├─ Better Auth (sessions, email verification, password reset, orgs)
       ├─ Prisma → PostgreSQL (system of record)
       ├─ Redis (rate limits, BullMQ)
       └─ Workers (BullMQ) → email send / campaign / import jobs
```

## Tenancy model

1. **User** authenticates with Better Auth.
2. **Organization** is the tenant boundary.
3. **Member** links users to organizations with roles:
   - `owner` — full control
   - `admin` — manage members/settings (non-destructive billing later)
   - `member` — operational access
4. Session stores `activeOrganizationId`.
5. Server helpers (`requireWorkspace`, `requireRole`) resolve membership server-side.
6. Domain tables include required `organizationId` foreign keys.

Never trust a client-supplied organization id without membership verification.

## Application layers

```
src/
  app/                 # routes (auth, dashboard, APIs)
  components/          # UI + layout
  lib/                 # auth, db, redis, queue, env, logger, validations
  server/              # services, audit, future domain use-cases
  types/               # shared types
workers/               # BullMQ processors
prisma/                # schema, migrations, seed
```

## Auth

- Provider: Better Auth + Prisma adapter
- Features enabled in foundation:
  - Email/password signup + login
  - Secure httpOnly cookies / session tokens
  - Email verification (links logged in development)
  - Forgot/reset password
  - Organization plugin + workspace switching
  - Built-in + Redis rate limiting hooks
- Route protection:
  - `src/proxy.ts` cookie gate for dashboard routes
  - Dashboard layout verifies session, email verification, membership

## Data model

Core auth/org tables plus audience and campaign domains:

- Audience: `Contact`, `ContactList`, `Tag`, `Segment`, `ContactNote`, `ContactEvent`, `ConsentEvent`, `ContactImport`
- Engage: `Campaign` (includes `editorJson` + `htmlContent`), `CampaignRecipient`, `EmailTemplate` (gallery + designer JSON), `Automation` + `AutomationVersion` / `AutomationEnrollment` / `AutomationStepRun`
- Assets: `MediaAsset` (Blob/local storage metadata)
- Sending: `EmailProviderConfig`, `EmailOutbox`
- Capture: `SignupForm`, `LandingPage`
- Platform: `Integration`, `OrganizationSettings` (includes mailing address + campaign rate tunables), `BillingAccount`
- Observability: `AuditLog`, `Activity`

Contacts include compliance fields (`consentStatus`, `consentSource`, `consentAt`, `suppressed`, bounce/complaint timestamps). Imports never silently reactivate unsubscribed/suppressed contacts. Campaign sends re-check suppression immediately before each recipient send.

## Campaign send pipeline

1. User confirms send (`SEND`) after audience estimate + mailing address check.
2. Campaign status atomically moves to `queued` and `sendGeneration` increments (prevents duplicate restarts).
3. Prior `CampaignRecipient` rows for that campaign are cleared.
4. `campaign-dispatch` job streams eligible contacts into recipient rows (cursor batches, unique email + idempotency key).
5. `email-send` jobs process recipient batches with provider rate limiting, retries, and pause/cancel checks.
6. Development provider writes to `EmailOutbox`. SMTP/SES require `ENABLE_EMAIL_SENDING=true`.

## Automation pipeline

1. Builder saves draft `workflowJson` (nodes/edges/settings).
2. Activate publishes immutable `publishedJson` + `AutomationVersion` snapshot.
3. Triggers (subscribe, list/tag, signup form, custom field, date scan, manual, integration) enroll contacts with unique `(automationId, contactId, triggerKey)`.
4. `automation` queue advances enrollments: actions, conditions, waits (timezone-aware), with step-run idempotency keys.
5. Safety: max-step loop guard, suppressed/unsubscribed skip + exit, duplicate enrollment prevention, pause/resume/stop lifecycle.

## Tracking & analytics

- Campaign HTML is rewritten at send time with signed click redirects and an open pixel.
- Events land in `EmailTrackingEvent` (+ `CampaignLink` rollups). Unique opens/clicks are first-event-per-recipient.
- Reports aggregate campaign counters and tracking events with date filters; exports are CSV.
- Open metrics are never presented as verified human attention (privacy proxies / scanners).

## Jobs

BullMQ queues:

- `email-send` — recipient batch sends (implemented)
- `campaign-dispatch` — materialize + enqueue campaign recipients / scheduled starts (implemented)
- `contact-import` — CSV imports in batches (implemented)
- `automation` — advance enrollments + date-based scans (implemented)

If Redis/BullMQ is unavailable locally, imports, immediate campaign dispatch, and immediate automation advances fall back to in-process execution. Delayed waits and schedules require Redis + `npm run worker`.

## Security controls

- Zod validation on auth inputs
- Password hashing via Better Auth crypto
- Secure cookies / session rotation settings
- Tenant isolation helpers
- Workspace RBAC matrix (`src/lib/auth/workspace-rbac.ts`) + `requireWorkspacePermission`
- Audit log writer + workspace viewer (`/settings/audit`) and platform viewer
- Team invites via Better Auth organization plugin (`/settings/team`, `/accept-invitation`)
- `.env` excluded from git; `.env.example` documents required keys
- No secrets in client bundles

See `docs/WORKSPACE_RBAC.md` for role/permission details.

## Local infrastructure

- `docker-compose.yml`: Postgres 16 + Redis 7 (+ optional Mailpit profile)
- `npm run db:embedded`: fallback embedded Postgres when Docker is unavailable

## Next architectural milestones

1. HTML sanitization for designer/campaign previews
2. Full SNS cryptographic verification for SES webhooks
3. Redis + worker e2e coverage beyond inline fallback
4. Complete third-party OAuth exchanges once credentials exist
5. Scale/load testing for multi-million contact audiences
