# MailFlow REST API

Base URL: `/api/v1`

## Authentication

Create a key in **Settings → API keys**. Send it as:

```http
Authorization: Bearer mf_live_...
```

or

```http
X-Api-Key: mf_live_...
```

Keys are stored as SHA-256 hashes. Raw secrets are shown once on create/rotate. Permissions are scoped per key. Requests are rate-limited per key (`API_RATE_LIMIT_PER_MINUTE`, default 120/min).

## Permissions

- `contacts:read` / `contacts:write`
- `lists:read` / `lists:write`
- `tags:read` / `tags:write`
- `campaigns:read` / `campaigns:write`
- `segments:read` / `segments:write`

## Endpoints

### Contacts

- `GET /api/v1/contacts` — list (`q`, `status`, `page`, `pageSize`, …)
- `POST /api/v1/contacts` — create
- `GET /api/v1/contacts/:contactId`
- `PATCH /api/v1/contacts/:contactId`
- `DELETE /api/v1/contacts/:contactId`

### Lists

- `GET /api/v1/lists`
- `POST /api/v1/lists` — `{ "name": "...", "description": "..." }`

### Tags

- `GET /api/v1/tags`
- `POST /api/v1/tags` — `{ "name": "...", "color": "#16a34a" }`

### Campaigns

- `GET /api/v1/campaigns`
- `POST /api/v1/campaigns` — campaign create payload (same shape as the dashboard)

### Segments

- `GET /api/v1/segments`
- `POST /api/v1/segments` — `{ "name": "...", "rules": { "operator": "and", "conditions": [...] } }`

## Errors

JSON body:

```json
{ "message": "...", "code": "PLAN_LIMIT", "details": {} }
```

Common codes: `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `PLAN_LIMIT`, `RATE_LIMITED`, `NOT_FOUND`.

## Tenant isolation

API keys belong to a single organization. All reads/writes are scoped to that organization ID resolved from the key hash — never from client-supplied tenant IDs.
