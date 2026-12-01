# Workspace RBAC & Team

## Roles

| Role | Capabilities |
|---|---|
| `owner` | Full workspace control including billing, team, send, settings, audit |
| `admin` | Same operational permissions as owner (including billing in current matrix) |
| `member` | Prepare audience/content (contacts, campaigns drafts, automations drafts, templates, forms). **Cannot** send campaigns, manage sender settings, API keys, webhooks, integrations, team, or read audit logs |

Matrix source of truth: `src/lib/auth/workspace-rbac.ts`.

## Enforcement

- `requireWorkspacePermission(permission)` in `src/lib/auth/session.ts`
- Sensitive actions gated, including:
  - Campaign send/schedule/pause/resume/cancel → `campaigns:send`
  - Provider / mailing settings → `settings:write`
  - Automation activate/pause/resume/stop → `automations:manage`
  - Team mutations → `team:manage`
  - Audit viewer → `audit:read`

## Team invites

- UI: `/settings/team`
- Accept: `/accept-invitation?invitationId=...`
- Invites use Better Auth organization invitations + `sendInvitationEmail`
- Plan seat checks via `assertWithinTeamMemberLimit` before invite and accept
- Last-owner protection on role change / remove

## Audit log vs activity feed

| Stream | Purpose | UI |
|---|---|---|
| `AuditLog` | Security / configuration events | `/settings/audit` (workspace), `/admin/system` (platform) |
| `Activity` | Product timeline (campaigns sent, etc.) | Dashboard feed |

Workspace audit supports search, filters, pagination, metadata expand, and CSV export.
