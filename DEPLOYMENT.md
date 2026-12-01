# MailFlow Production Deployment

## VPS requirements

Minimum for a single-tenant pilot / small production:

| Resource | Recommendation |
|---|---|
| CPU | 2 vCPU |
| RAM | 4 GB (8 GB preferred with workers + Postgres on same host) |
| Disk | 40 GB SSD |
| OS | Ubuntu 22.04/24.04 LTS |
| Network | Public HTTPS (80/443), private DB/Redis preferred |

Components:

1. **Web** — Next.js (`npm run start`)
2. **Worker** — BullMQ (`npm run worker`) — required for scheduled campaigns, imports, automations, webhook retries
3. **PostgreSQL 16**
4. **Redis 7**
5. Reverse proxy with TLS (Caddy or Nginx)

## Docker Compose (app + infra)

`docker-compose.yml` already provides Postgres, Redis, and optional Mailpit.

Recommended production overlay pattern:

```bash
# 1) Infra
docker compose up -d postgres redis

# 2) Build app image
docker build -t mailflow:latest .

# 3) Run web
docker run -d --name mailflow-web --env-file .env -p 3000:3000 \
  --network host mailflow:latest

# 4) Run worker (same image, different command)
docker run -d --name mailflow-worker --env-file .env \
  --network host mailflow:latest npm run worker
```

For isolated networks, attach containers to the Compose network instead of `--network host`.

## Bare-metal / systemd sketch

```bash
sudo useradd -m -s /bin/bash mailflow
sudo -u mailflow bash
cd /opt/mailflow
git clone <your-repo> .
cp .env.example .env
# edit .env with production secrets
npm ci
npx prisma generate
npm run db:migrate:deploy
npm run build
```

Create two units: `mailflow-web.service` (`npm run start`) and `mailflow-worker.service` (`npm run worker`).

## Domain + SSL

1. Point `A`/`AAAA` records for `app.example.com` to the VPS.
2. Terminate TLS at Caddy/Nginx and proxy to `127.0.0.1:3000`.
3. Set:

```env
NEXT_PUBLIC_APP_URL=https://app.example.com
BETTER_AUTH_URL=https://app.example.com
```

## Environment variables (required)

| Variable | Notes |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `REDIS_URL` | Redis connection string |
| `BETTER_AUTH_SECRET` | ≥32 random chars |
| `BETTER_AUTH_URL` / `NEXT_PUBLIC_APP_URL` | Public HTTPS origin |
| `NODE_ENV` | `production` |
| `ENABLE_EMAIL_SENDING` | `true` only after SES/SMTP is verified |
| `PLATFORM_ADMIN_EMAILS` | Break-glass platform admins |
| `EMAIL_SECRETS_KEY` | Optional dedicated AES key for provider secrets |
| `STRIPE_*` | Required for live billing |
| `BLOB_READ_WRITE_TOKEN` | Recommended for production image storage |
| `SES_WEBHOOK_TOKEN` | Shared secret for `/api/webhooks/ses` |

See `.env.example` for the full list.

## Database migrations

```bash
npx prisma generate
npm run db:migrate:deploy
npm run db:seed   # optional demo data — skip on production unless intentional
```

## Worker deployment

Workers must share the same `DATABASE_URL`, `REDIS_URL`, and secrets as the web process.

```bash
npm run worker
```

Queues: `campaign-dispatch`, `email-send`, `contact-import`, `automation`, `outbound-webhook`.

Without Redis + worker:

- Immediate campaign sends fall back to inline processing on the web process
- **Scheduled campaigns will not fire**
- Webhook retries / heavy imports are degraded

## Storage

- Dev: local `.data/uploads`
- Prod: set `BLOB_READ_WRITE_TOKEN` (Vercel Blob) or mount durable disk for local storage

## Backups

PostgreSQL:

```bash
pg_dump -Fc "$DATABASE_URL" -f "mailflow-$(date +%F).dump"
```

Redis (AOF enabled in Compose):

```bash
redis-cli -u "$REDIS_URL" BGSAVE
```

Store dumps off-box (S3/Backblaze). Test restore quarterly.

## Restore

```bash
pg_restore --clean --if-exists -d "$DATABASE_URL" mailflow-YYYY-MM-DD.dump
npm run db:migrate:deploy
```

## Monitoring & logs

- App logs: stdout JSON via Pino (`LOG_LEVEL=info`)
- Health: `GET /api/health`
- Admin system page: queue depth, provider inventory (platform admin)
- Alert on: 5xx rate, Redis down, worker heartbeats missing, bounce/complaint spikes

## Updating the application

```bash
git pull
npm ci
npx prisma generate
npm run db:migrate:deploy
npm run build
# restart web + worker (zero-downtime: start new, drain old)
```

## Exact local-to-prod checklist

```bash
cp .env.example .env
# fill production secrets
docker compose up -d postgres redis
npm ci
npx prisma generate
npm run db:migrate:deploy
npm run build
npm run start          # terminal 1
npm run worker         # terminal 2
```

Verification:

```bash
npm run verify
curl -fsS "$NEXT_PUBLIC_APP_URL/api/health"
```
