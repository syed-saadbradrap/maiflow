export const API_PERMISSIONS = [
  "contacts:read",
  "contacts:write",
  "lists:read",
  "lists:write",
  "tags:read",
  "tags:write",
  "campaigns:read",
  "campaigns:write",
  "segments:read",
  "segments:write",
] as const;

export type ApiPermission = (typeof API_PERMISSIONS)[number];

export const ALL_API_PERMISSIONS: ApiPermission[] = [...API_PERMISSIONS];

export function normalizePermissions(input: unknown): ApiPermission[] {
  if (!Array.isArray(input)) return [];
  const allowed = new Set<string>(API_PERMISSIONS);
  return input.filter((item): item is ApiPermission => typeof item === "string" && allowed.has(item));
}

export function hasPermission(granted: unknown, required: ApiPermission) {
  const list = normalizePermissions(granted);
  return list.includes(required);
}
