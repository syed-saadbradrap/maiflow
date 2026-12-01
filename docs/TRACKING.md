# Email tracking & analytics

MailFlow tracks campaign engagement with:

- **Open pixel** — `GET /api/t/o/:token` returns a 1×1 GIF and records an `open` event when tracking is enabled.
- **Click redirects** — marketing links are rewritten to `GET /api/t/c/:token`, which records a `click` event then redirects to the destination URL.

Tracking tokens are signed and contain organization/campaign/recipient identifiers only. **Email addresses are not embedded in tracking URLs.** Client IPs are stored as salted hashes (`ipHash`), not raw addresses.

## Privacy & accuracy limitations

Modern email clients and security products affect open metrics:

- **Apple Mail Privacy Protection (MPP)** and similar features may prefetch images, generating open events without a human viewing the message.
- Corporate secure-email gateways and link scanners may prefetch links and pixels.
- Image blocking prevents open pixels from firing even when a human reads the email.

Because of this:

- MailFlow **does not** label pixel opens as verified human opens.
- Contact timelines mark opens with `verifiedHuman: false`.
- Reports show both total opens and **unique opens** (first tracked open per recipient). Treat open rates as directional, not forensic proof of attention.
- Click events are generally more reliable than opens, but can still include automated scanners.

Disable tracking for a deployment with `EMAIL_TRACKING_ENABLED=false`.

## Development notes

When the development email provider succeeds, MailFlow also records a `delivered` event so local analytics remain useful without ESP webhooks. Production delivery/bounce/complaint ingestion still belongs in ESP webhook handlers.
