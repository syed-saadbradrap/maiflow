# MailFlow

Multi-tenant email marketing SaaS (campaigns, automations, forms, analytics, billing, API, platform admin).

## Stack

- Next.js App Router + React + TypeScript
- Tailwind CSS + shadcn/ui
- PostgreSQL + Prisma
- Redis + BullMQ workers
- Better Auth
- Stripe billing, Amazon SES / SMTP / development providers
- Vitest, Zod, Pino

## Quick start

```bash
npm install
cp .env.example .env
# set BETTER_AUTH_SECRET to 32+ random characters

npm run docker:up          # Postgres + Redis (preferred)
# or: npm run db:embedded  # Postgres-only fallback without Docker

npm run db:generate
npm run db:migrate
npm run db:seed

npm run dev                # web — http://localhost:3000
npm run worker             # required for schedules / queue jobs
```

Demo login (seed only): `demo@mailflow.dev` / `Password123!`

## Product areas

| Area | Status |
|---|---|
| Auth, orgs, roles, workspace switch | Implemented + tested |
| Contacts, CSV import, lists, tags, segments | Implemented + tested |
| Campaigns, schedule, pause/resume/cancel, batch send | Implemented; integration-tested with **development** provider |
| Email designer + templates + assets | Implemented + unit tests |
| Automations | Implemented + tests |
| Signup forms + landing pages | Implemented + tests |
| Analytics / open-click tracking | Implemented + tests |
| Billing (Stripe) + entitlements | Implemented; needs live Stripe keys for checkout |
| REST API + outbound webhooks | Implemented + tests |
| Integrations scaffolding | Scaffolded; OAuth needs provider credentials |
| Platform admin panel | Implemented + tests |
| Team invites + workspace RBAC | Implemented + tests (`/settings/team`, `/accept-invitation`) |
| Workspace audit log | Implemented + tests (`/settings/audit`) |
| SES bounce/complaint webhook | Implemented (`/api/webhooks/ses`); needs AWS wiring |

## Production docs

| Doc | Purpose |
|---|---|
| [DEPLOYMENT.md](./DEPLOYMENT.md) | VPS, Docker, SSL, migrations, workers, backups |
| [SECURITY.md](./SECURITY.md) | Controls, residual risks, production requirements |
| [EMAIL_SETUP.md](./EMAIL_SETUP.md) | Amazon SES: SPF/DKIM/DMARC, bounces, complaints |
| [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) | REST API entrypoint |
| [FINAL_REPORT.md](./FINAL_REPORT.md) | Honest readiness / test / gap report |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System design |
| [docs/](./docs/) | Billing, webhooks, integrations, admin, tracking |

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Next.js development |
| `npm run build` / `npm run start` | Production web |
| `npm run worker` | BullMQ workers |
| `npm run lint` / `typecheck` / `test` | Quality gates |
| `npm run verify` | lint + typecheck + test + build |
| `npm run db:migrate:deploy` | Apply migrations in production |
| `npm run docker:up` | Start Postgres + Redis |

## Safety

- Automated tests use the **development** email provider only — they do not send real campaigns.
- Keep `ENABLE_EMAIL_SENDING=false` until SES/SMTP domains are verified.
- Never commit `.env`.

## License

Private / proprietary unless otherwise stated.
