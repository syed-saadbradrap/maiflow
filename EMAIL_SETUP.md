# Amazon SES Setup for MailFlow

Use this guide to move from the **development outbox** to production SES sending. Keep `ENABLE_EMAIL_SENDING=false` until domain authentication and sandbox exit are complete.

## 1. AWS account setup

1. Create/sign in to an AWS account.
2. Prefer a dedicated SES-capable IAM user or role with least privilege:
   - `ses:SendEmail`, `ses:SendRawEmail`
   - `ses:GetAccount`, identity management as needed
3. Create access keys **only** if using static keys in MailFlow provider config. Prefer rotating keys and encrypting them at rest (MailFlow encrypts provider secrets with AES-GCM).

## 2. Request production access

New SES accounts start in the **sandbox** (can only send to verified addresses).

1. Open **Amazon SES → Account dashboard → Request production access**
2. Describe mailing type (marketing/transactional), bounce handling, unsubscribe process, and expected volume
3. Wait for approval before large campaigns

## 3. Domain verification

1. SES → **Verified identities → Create identity → Domain**
2. Enter your sending domain (e.g. `mail.example.com` or apex `example.com`)
3. Enable **DKIM** (Easy DKIM)
4. Publish the DNS records SES provides

### SPF

Add a TXT record on the domain/subdomain used in MAIL FROM / From header, for example:

```txt
v=spf1 include:amazonses.com ~all
```

If the domain already has SPF, merge `include:amazonses.com` into the existing record (do not create two SPF records).

### DKIM

Publish the 3 CNAME records from SES Easy DKIM. Wait until SES shows **DKIM: Successful**.

### DMARC

Publish a DMARC TXT record at `_dmarc.example.com`:

```txt
v=DMARC1; p=none; rua=mailto:dmarc@example.com; pct=100
```

Start with `p=none`, monitor, then tighten to `quarantine`/`reject` once aligned.

### Custom MAIL FROM (recommended)

Configure a custom MAIL FROM subdomain (e.g. `bounce.mail.example.com`) in SES and add the MX/TXT records SES shows. Improves alignment and deliverability.

## 4. MailFlow sending configuration

1. Sign in to MailFlow → **Settings → Email providers**
2. Add **Amazon SES** provider with region + access key/secret (or configured credentials)
3. Set From email to an address on the verified domain
4. Set organization **mailing address** (required for compliance footers)
5. Configure org/campaign rate limits below SES account limits
6. Only then set:

```env
ENABLE_EMAIL_SENDING=true
```

7. Send a small test campaign to owned inboxes with the development provider first, then SES

## 5. Rate limits

- SES enforces account-level **sending quota** and **max send rate**
- MailFlow additionally rate-limits per org/provider (`campaignRatePerSecond`, provider `rateLimitPerSecond`)
- Start conservatively (e.g. 5–14 msg/s) and raise after reputation stabilizes
- Request SES limit increases in the AWS console when needed

## 6. Bounce handling

1. Create an SNS topic (e.g. `mailflow-ses-events`)
2. SES identity / configuration set → event destination → SNS for **Bounce**
3. Subscribe the HTTPS endpoint:

```text
https://app.example.com/api/webhooks/ses
```

4. Confirm the SNS subscription in AWS (or carefully use `SES_SNS_AUTO_CONFIRM=true` once)
5. Optionally set `SES_WEBHOOK_TOKEN` and configure SNS to send header `x-mailflow-ses-token` via a verified intermediary, or restrict by network policy

MailFlow maps SES bounce notifications to campaign recipients and **suppresses contacts on hard bounces**.

## 7. Complaint handling

1. Add **Complaint** to the same SES → SNS event destination
2. MailFlow records complaints, increments campaign counters, and suppresses the contact (`complained` + opted out)

## 8. Configuration sets (recommended)

Create a SES configuration set with event publishing for:

- send
- delivery
- bounce
- complaint
- reject

Wire tags/`configurationSetName` in the SES provider when extending provider options.

## 9. Warm-up & compliance checklist

- [ ] Domain DKIM/SPF/DMARC valid
- [ ] Production access approved
- [ ] Mailing address present in MailFlow settings
- [ ] Unsubscribe link present (MailFlow injects automatically)
- [ ] Bounce + complaint webhooks confirmed
- [ ] Small seed list warmed before large blasts
- [ ] Suppression list respected (unsubscribed/bounced/complained)

## 10. Local / non-SES testing

Do **not** send real campaigns during automated tests.

- Default provider: **development** (stores outbox rows; no external delivery)
- Optional Mailpit: `docker compose --profile email up -d`
- Campaign integration tests use the development provider only

Related docs: `docs/EMAIL_PROVIDERS.md`, `docs/TRACKING.md`.
