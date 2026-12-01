# Email provider configuration

MailFlow sends campaigns through server-side providers. Credentials never ship to the browser.

## Safety gates

1. Default provider is **Development outbox** (writes to `email_outbox`, does not deliver externally).
2. SMTP and Amazon SES are blocked unless `ENABLE_EMAIL_SENDING=true`.
3. Marketing sends require a physical **mailing address** in Settings.
4. Unsubscribed, suppressed, bounced, complained, invalid, and opted-out contacts are excluded before and during send.

Do not claim live SES/SMTP delivery works until you have tested with your own valid credentials and the flag enabled.

## Development provider

- Auto-created per organization.
- Use for UI, queue, pause/resume/cancel, and suppression tests.
- Inspect rows in the `email_outbox` table.

## SMTP

In **Settings → Email providers**:

1. Choose type `SMTP`.
2. Enter host, port, username, password, encryption (`tls` recommended).
3. Optional: set rate limit / daily limit / default.
4. Click **Test**.
5. Only after a successful test, set `ENABLE_EMAIL_SENDING=true` and send a tiny campaign to an address you control.

Local Mailpit example (Docker Compose):

- Host: `localhost`
- Port: `1025`
- Username/password: empty
- Encryption: `none`

## Amazon SES

1. In AWS SES, verify your **domain** (preferred) or individual sender email.
2. Leave the SES sandbox or request production access before bulk sending.
3. Create an IAM user/policy with `ses:SendEmail` (and related) permissions.
4. In MailFlow Settings, add an SES provider with:
   - Region (for example `us-east-1`)
   - Access key ID / secret access key
   - Optional configuration set name
5. Test the provider.
6. Set `ENABLE_EMAIL_SENDING=true`.
7. Send a single-recipient campaign first.

Secrets are encrypted at rest with `EMAIL_SECRETS_KEY` (falls back to `BETTER_AUTH_SECRET`).

## Workers and Redis

For production-scale sending and delayed schedules:

```bash
npm run docker:up
npm run worker
```

Without Redis, the web app falls back to inline dispatch for immediate sends. Scheduled campaigns need Redis + the worker process.

## Tunables

Organization settings:

- `campaignBatchSize`
- `campaignRatePerSecond`
- `campaignWorkerConcurrency`

Provider settings:

- `rateLimitPerSecond`
- `dailyLimit`

Environment:

- `CAMPAIGN_WORKER_CONCURRENCY`
- `ENABLE_EMAIL_SENDING`
- `EMAIL_SECRETS_KEY`
