# Integrations

Architecture lives under `/integrations` with provider catalog, encrypted credentials, OAuth state, and settings UI.

| Provider | Auth | Required env |
|---|---|---|
| Shopify | OAuth | `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `SHOPIFY_SCOPES` + shop domain in settings |
| WooCommerce | OAuth | `WOOCOMMERCE_CLIENT_ID`, `WOOCOMMERCE_CLIENT_SECRET` + store URL |
| WordPress | OAuth | `WORDPRESS_CLIENT_ID`, `WORDPRESS_CLIENT_SECRET` + site URL |
| Zapier | API / catch hook | Zapier hook URL in settings (no server env required) |
| Google Sheets | OAuth | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI` |

OAuth callback: `GET /api/integrations/oauth/callback`

When credentials are missing, the UI shows which env vars are required and OAuth connect returns a clear `CONFIGURATION_ERROR` instead of pretending to succeed.

## Shopify

1. Create a custom app in Shopify Partners.
2. Set env vars above.
3. Save `shopDomain` (e.g. `example.myshopify.com`) in integration settings.
4. Click **Connect OAuth**.

## WooCommerce / WordPress

Settings capture the store/site URL. Full authorize-URL wiring depends on your app’s redirect + callback configuration with the provider; see missing-env messaging in the UI.

## Zapier

Paste a Zapier Catch Hook URL into settings. Prefer MailFlow outbound webhooks (`/settings/webhooks`) for signed event delivery into Zapier.

## Google Sheets

Configure Google Cloud OAuth client with redirect URI pointing at `/api/integrations/oauth/callback` (or `GOOGLE_OAUTH_REDIRECT_URI`). Save spreadsheet ID, then connect OAuth.
