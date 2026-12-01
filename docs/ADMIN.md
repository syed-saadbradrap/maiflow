# Platform super admin panel

MailFlow’s control plane lives at `/admin`. Access is separate from workspace membership roles.

## Authorization

Platform roles on `User.platformRole`:

| Role | Capabilities |
|---|---|
| `support` | Read dashboard, users, orgs, plans, infra, compliance, system/audit |
| `admin` | Support + suspend users/orgs, manage plans, retry jobs, resolve abuse |
| `super_admin` | Admin + assign platform roles |

Bootstrap allow-list:

```env
PLATFORM_ADMIN_EMAILS=demo@mailflow.dev
```

Emails in that list are elevated to `super_admin` on admin access. Server actions/pages call `requirePlatformPermission(...)` — UI hiding alone is not trusted.

Admin mutations write `platform.*` audit log entries.

## Features

- **Dashboard** — users, orgs, subscriptions, contacts, campaigns, email volume, queues, providers, activity
- **Users** — search, detail, suspend/reactivate (revokes sessions), platform roles, org membership roles, usage
- **Organizations** — list/detail, members, subscription, usage, campaigns, providers, suspend/reactivate
- **Plans** — create/edit pricing, limits, features, enable/disable
- **Infrastructure** — provider inventory (no secrets), queues, failed jobs + retry, campaign monitoring
- **Domains** — SPF/DKIM/DMARC/sender verification guide + provider status notes
- **Compliance** — suppressions, unsubscribes, bounces, complaints, consent history, abuse reports
- **System** — DB/Redis/storage/worker health, audit logs, activity

## Security notes

- Suspended users cannot use the workspace app; sessions are deleted on suspend.
- Suspended organizations are excluded from workspace switching.
- Provider secrets are never rendered in the admin UI.
- Tenant data remains organization-scoped except for intentional cross-tenant admin queries.

## Local demo

Seed sets `demo@mailflow.dev` as `super_admin`. Sign in and open **Platform admin** from the user menu, or visit `/admin`.
