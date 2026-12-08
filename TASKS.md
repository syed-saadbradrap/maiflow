# MailFlow Tasks

## Foundation (Phase 0)

| Task | Status |
|---|---|
| Analyze project directory / initialize Next.js | Completed |
| Scalable folder structure | Completed |
| TypeScript configuration | Completed |
| Tailwind + premium light/green theme | Completed |
| shadcn/ui baseline components | Completed |
| Prisma + PostgreSQL schema (multi-tenant) | Completed |
| Redis + BullMQ scaffolding | Completed |
| Docker Compose (Postgres/Redis/Mailpit) | Completed |
| `.env.example` + env validation helper | Completed |
| DB connection (`src/lib/db/prisma.ts`) | Completed |
| Logging + error handling foundation | Completed |
| Reusable UI components | Completed |
| Dashboard layout + sidebar navigation | Completed |
| Authentication (signup/login/logout/verify/reset) | Completed |
| User + organization models | Completed |
| Roles: Owner, Admin, Member | Completed |
| Protected routes (`proxy.ts` + layout checks) | Completed |
| Workspace switching | Completed |
| Development seed data | Completed |
| README / ARCHITECTURE / DEVELOPMENT_PLAN / TASKS | Completed |
| Embedded Postgres fallback script (no Docker) | Completed |
| Next.js 16 Cache Components / Suspense auth shell | Completed |

## Phase 1 — Audience & contacts

| Task | Status |
|---|---|
| Extended contact model | Completed |
| Contact CRUD + profile + notes + timeline | Completed |
| Search, pagination, sorting, filtering | Completed |
| Bulk delete / tagging / list assignment | Completed |
| CSV export | Completed |
| CSV import wizard | Completed |
| Background import processing | Completed |
| Lists / tags / dynamic segments | Completed |
| Compliance guards | Completed |
| Audience overview | Completed |
| Tenant-isolation + compliance tests | Completed |

## Phase 2 — Campaigns & bulk sending

| Task | Status |
|---|---|
| Campaign model + recipient jobs + providers | Completed |
| Campaign CRUD / drafts / duplicate / delete | Completed |
| Audience selection + estimate | Completed |
| Confirm send + schedule / cancel schedule | Completed |
| Pause / resume / cancel with sendGeneration idempotency | Completed |
| BullMQ dispatch + recipient batch workers | Completed |
| Development / SMTP / SES providers | Completed |
| Personalization + List-Unsubscribe + mailing footer | Completed |
| Campaign UI + provider settings | Completed |
| Schedule cancel removes delayed job + draft dispatch guard | Completed |
| Pause resets in-flight `sending` recipients | Completed |
| Retryable failures re-enqueued | Completed |

## Phase 3 — Email designer & templates

| Task | Status |
|---|---|
| Visual email editor + templates + assets | Completed |
| Campaign design integration | Completed |
| Designer unit tests | Completed |

## Phase 4 — Automations

| Task | Status |
|---|---|
| Workflow builder + engine + worker | Completed |
| Enrollment safety + analytics | Completed |
| Automation tests | Completed |

## Phase 5 — Signup forms & landing pages

| Task | Status |
|---|---|
| Form/landing builders + public routes | Completed |
| Submit API + double opt-in | Completed |
| Redirect URL sanitization (same-origin) | Completed |

## Phase 6 — Analytics & reporting

| Task | Status |
|---|---|
| Tracking + reports + CSV export | Completed |
| Privacy limitations documented | Completed |

## Phase 7 — Billing, API, webhooks, integrations

| Task | Status |
|---|---|
| Plans + Stripe billing + entitlements | Completed |
| REST API + hashed keys + rate limits | Completed |
| Outbound webhooks (signed) + SSRF URL policy | Completed |
| Integrations scaffolding | Completed |
| Tenant plan editor removed (platform-admin only) | Completed |

## Phase 8 — Platform super admin

| Task | Status |
|---|---|
| Platform roles + admin panel + docs/tests | Completed |

## Phase 9 — Production readiness

| Task | Status |
|---|---|
| Security hardening (tokens, logs, rate-limit fail-closed, plan ACL) | Completed |
| SES bounce/complaint webhook ingress | Completed |
| Dockerfile | Completed |
| DEPLOYMENT.md / SECURITY.md / EMAIL_SETUP.md / API_DOCUMENTATION.md / FINAL_REPORT.md | Completed |
| README + TASKS + DEVELOPMENT_PLAN updated | Completed |
| Lint / typecheck / tests / build verification | Completed (65 tests + production build) |

## Phase 10 — Workspace team, RBAC, audit

| Task | Status |
|---|---|
| Workspace RBAC matrix (`workspace-rbac.ts`) + `requireWorkspacePermission` | Completed |
| Harden campaign send / settings / automation lifecycle permissions | Completed |
| Team service: invite, cancel, accept, role change, remove + seat limits | Completed |
| Team UI `/settings/team` + accept flow `/accept-invitation` | Completed |
| Invitation email hook (Better Auth `sendInvitationEmail`) | Completed |
| Workspace audit service (filter/paginate/export) + `/settings/audit` UI | Completed |
| Docs (`docs/WORKSPACE_RBAC.md`) + tests | Completed |

## Remaining hardening (code)

| Task | Status |
|---|---|
| Sanitize campaign/designer HTML previews (DOMPurify) | Completed |
| Full SNS signature certificate verification for SES webhooks | Completed |
| Magic-byte validation for uploads | Completed |
| Neon/Vercel Prisma pool tuning + transient DB retry | Completed |
| Mailchimp-style HTML/ZIP bulk template import | Completed |

## Remaining (needs your credentials / infra — not fakeable in code)

- Live Stripe checkout (`STRIPE_*` keys + Price IDs on plans)
- Live SES/SMTP send (`ENABLE_EMAIL_SENDING=true` + verified domain DNS)
- Hosted Redis + `npm run worker` process (schedules / automation waits)
- Complete provider OAuth exchanges (Shopify/Woo/WP/Google app credentials)
- Redis + worker e2e suite against a live queue
- Nested column child visual editing refinements
- Load testing at multi-million contact scale
- Queue concurrency / SLO dashboards
- Deliverability tooling beyond SES basics
