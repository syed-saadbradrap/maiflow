const TOKEN_RE = /\{\{\s*([a-zA-Z0-9_]+)(?:\s*\|\s*([^}]+))?\s*\}\}/g;

export type PersonalizationContext = {
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  company?: string | null;
  unsubscribe_url?: string | null;
  mailing_address?: string | null;
  [key: string]: string | null | undefined;
};

export function personalizeTemplate(template: string, context: PersonalizationContext) {
  return template.replace(TOKEN_RE, (_match, key: string, fallback?: string) => {
    const value = context[key];
    if (value !== undefined && value !== null && String(value).length > 0) {
      return String(value);
    }
    return (fallback ?? "").trim();
  });
}

export function extractPersonalizationKeys(template: string) {
  const keys = new Set<string>();
  for (const match of template.matchAll(TOKEN_RE)) {
    keys.add(match[1]);
  }
  return Array.from(keys);
}
