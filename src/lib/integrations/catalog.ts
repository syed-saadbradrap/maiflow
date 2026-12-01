export type IntegrationProviderId =
  | "shopify"
  | "woocommerce"
  | "wordpress"
  | "zapier"
  | "google_sheets";

export type IntegrationCatalogItem = {
  id: IntegrationProviderId;
  name: string;
  description: string;
  authType: "oauth" | "api_key" | "webhook";
  docsPath: string;
  requiredEnv: string[];
  scopes: string[];
  settingsFields: Array<{
    key: string;
    label: string;
    type: "text" | "url" | "password";
    required?: boolean;
    help?: string;
  }>;
};

export const INTEGRATION_CATALOG: IntegrationCatalogItem[] = [
  {
    id: "shopify",
    name: "Shopify",
    description: "Sync customers and trigger campaigns from store events.",
    authType: "oauth",
    docsPath: "/docs/INTEGRATIONS.md#shopify",
    requiredEnv: ["SHOPIFY_CLIENT_ID", "SHOPIFY_CLIENT_SECRET", "SHOPIFY_SCOPES"],
    scopes: ["read_customers", "read_orders"],
    settingsFields: [
      { key: "shopDomain", label: "Shop domain", type: "text", required: true, help: "example.myshopify.com" },
    ],
  },
  {
    id: "woocommerce",
    name: "WooCommerce",
    description: "Connect a WooCommerce store via REST keys or OAuth app.",
    authType: "oauth",
    docsPath: "/docs/INTEGRATIONS.md#woocommerce",
    requiredEnv: ["WOOCOMMERCE_CLIENT_ID", "WOOCOMMERCE_CLIENT_SECRET"],
    scopes: ["read:customers", "read:orders"],
    settingsFields: [
      { key: "storeUrl", label: "Store URL", type: "url", required: true },
    ],
  },
  {
    id: "wordpress",
    name: "WordPress",
    description: "Capture form submissions and user registrations.",
    authType: "oauth",
    docsPath: "/docs/INTEGRATIONS.md#wordpress",
    requiredEnv: ["WORDPRESS_CLIENT_ID", "WORDPRESS_CLIENT_SECRET"],
    scopes: ["auth"],
    settingsFields: [
      { key: "siteUrl", label: "Site URL", type: "url", required: true },
    ],
  },
  {
    id: "zapier",
    name: "Zapier",
    description: "Trigger Zaps from MailFlow webhook events and API actions.",
    authType: "api_key",
    docsPath: "/docs/INTEGRATIONS.md#zapier",
    requiredEnv: [],
    scopes: [],
    settingsFields: [
      {
        key: "zapierHookUrl",
        label: "Zapier catch hook URL",
        type: "url",
        required: true,
      },
    ],
  },
  {
    id: "google_sheets",
    name: "Google Sheets",
    description: "Export contacts and sync sheet rows into lists.",
    authType: "oauth",
    docsPath: "/docs/INTEGRATIONS.md#google-sheets",
    requiredEnv: [
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "GOOGLE_OAUTH_REDIRECT_URI",
    ],
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
    settingsFields: [
      { key: "spreadsheetId", label: "Spreadsheet ID", type: "text", required: true },
    ],
  },
];

export function getIntegrationCatalogItem(id: string) {
  return INTEGRATION_CATALOG.find((item) => item.id === id) ?? null;
}

export function missingIntegrationEnv(item: IntegrationCatalogItem) {
  return item.requiredEnv.filter((key) => !process.env[key]?.trim());
}
