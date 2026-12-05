# Deploy MailFlow on Vercel

Build can succeed while the site still shows **“This page couldn’t load”** if environment variables are missing at **runtime**.

## Required environment variables

In **Vercel → Project → Settings → Environment Variables** (Production + Preview):

| Variable | Example / notes |
|---|---|
| `DATABASE_URL` | Neon **pooled** URL (`…-pooler…` / `pgbouncer=true`). App sets `connection_limit=1` on Vercel. |
| `DATABASE_URL_UNPOOLED` | Neon direct URL for `prisma migrate` (Marketplace usually injects this) |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` (≥32 chars) |
| `BETTER_AUTH_URL` | `https://your-app.vercel.app` |
| `NEXT_PUBLIC_APP_URL` | Same public URL as above |
| `NODE_ENV` | `production` (set automatically by Vercel) |
| `ENABLE_EMAIL_SENDING` | `false` until SES is ready |
| `PLATFORM_ADMIN_EMAILS` | Your admin email |
| `REDIS_URL` | Upstash Redis URL (recommended). Without it, queues/schedules are limited and rate limits fail open. |

Optional later: `STRIPE_*`, `BLOB_READ_WRITE_TOKEN`, `SES_WEBHOOK_TOKEN`, `EMAIL_SECRETS_KEY`.

After saving env vars: **Deployments → … → Redeploy**.

## Database setup (Neon)

1. Create a free Neon project (or Vercel Marketplace → Neon).
2. Copy the pooled `DATABASE_URL`.
3. Add it to Vercel env.
4. Run migrations once against that DB:

```bash
npx prisma migrate deploy
```

(or connect Neon to Vercel and run migrate from CI / local with the production URL)

## Redis (Upstash)

1. Create Upstash Redis.
2. Set `REDIS_URL=rediss://...` in Vercel.
3. Redeploy.

Workers (`npm run worker`) do **not** run on Vercel Functions. For scheduled campaigns / queue processing, run the worker on Railway/Fly/a VPS pointing at the same `DATABASE_URL` + `REDIS_URL`.

## Quick checklist

- [ ] `DATABASE_URL` set
- [ ] Migrations applied
- [ ] `BETTER_AUTH_SECRET` set (≥32)
- [ ] `BETTER_AUTH_URL` + `NEXT_PUBLIC_APP_URL` = your Vercel URL
- [ ] Redeploy after env changes
- [ ] Open `/api/health` → `"database":"ok"`
