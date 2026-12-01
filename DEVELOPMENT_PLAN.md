# MailFlow Development Plan

## Phase 0 — Foundation

- [x] Next.js + TypeScript + Tailwind project
- [x] shadcn/ui component baseline
- [x] Prisma schema + PostgreSQL
- [x] Redis + BullMQ scaffolding
- [x] Docker Compose
- [x] Env + logging + error types
- [x] Auth (signup/login/logout/verify/reset)
- [x] Organizations + roles + workspace switching
- [x] Protected dashboard shell + navigation
- [x] Dashboard metrics from real DB queries
- [x] Development seed data
- [x] Architecture docs

## Phase 1 — Audience core

- [x] Contact CRUD with tenant isolation
- [x] Lists, tags, segments APIs + UI
- [x] CSV import wizard + BullMQ/inline processor
- [x] Consent / unsubscribe / suppression compliance guards
- [x] Audience overview page with real aggregates
- [x] Contact profile (timeline, notes, consent history, engagement counts)

## Phase 2 — Content & campaigns

- [x] Campaign composer + audience selection
- [x] Drafts, duplicate, delete, schedule, send now, pause/resume/cancel
- [x] Recipient estimation + confirmation gate
- [x] BullMQ campaign/recipient pipeline with batching, rate limits, retries, idempotency
- [x] Providers: development outbox, SMTP, Amazon SES (encrypted secrets)
- [x] Progress UI + personalization + unsubscribe/compliance headers
- [x] Template visual editor + campaign design integration
- [x] Image asset library with Blob/local storage abstraction
- [x] Delivery event ingestion (SES SNS → bounce/complaint suppression)
- [x] Campaign detail analytics / report pages

## Phase 3 — Automations & capture

- [x] Automation trigger/action/condition engine
- [x] Visual workflow builder + templates + analytics
- [x] Enrollment safety
- [x] Signup form builder + public submit API
- [x] Landing page builder + public published pages
- [x] Double opt-in confirmation email + confirm endpoint

## Phase 4 — Analytics & reporting

- [x] Open/click tracking infrastructure
- [x] Workspace analytics dashboard + date filters
- [x] Campaign / list / segment / automation / contact reports
- [x] CSV exports + campaign report page
- [x] Document open-tracking limitations

## Phase 5 — Platform

- [x] Integrations architecture + settings/OAuth scaffolding
- [x] Billing entitlements + plan limits (Stripe)
- [x] Public REST API + API keys + outbound webhooks
- [x] Platform super admin panel
- [x] Team invites + RBAC matrix hardening
- [x] Workspace audit log viewer refinements

## Phase 6 — Scale & reliability

- [x] Production Dockerfile + deployment docs
- [x] Rate-limit fail-closed in production
- [x] Bounce/complaint handling (SES webhook path)
- [ ] Queue concurrency / SLO dashboards
- [ ] Deliverability tooling beyond SES basics
- [ ] Multi-region readiness
- [ ] Load testing at multi-million contact scale
- [ ] HTML sanitization for designer/campaign previews
- [ ] Full SNS cryptographic verification

## Engineering rules

1. No fake buttons that pretend to mutate data.
2. No fake analytics presented as live production metrics.
3. Every domain query is organization-scoped.
4. Prefer server-side authorization over UI hiding alone.
5. Keep docs (`TASKS.md`, architecture notes, `FINAL_REPORT.md`) current with shipped work.
6. Do not claim untested features are production-verified.
