export type WorkspaceRole = "owner" | "admin" | "member";

export type WorkspacePermission =
  | "campaigns:read"
  | "campaigns:write"
  | "campaigns:send"
  | "contacts:read"
  | "contacts:write"
  | "lists:write"
  | "tags:write"
  | "segments:write"
  | "automations:read"
  | "automations:write"
  | "automations:manage"
  | "templates:write"
  | "forms:write"
  | "landing:write"
  | "analytics:read"
  | "settings:read"
  | "settings:write"
  | "billing:manage"
  | "api:manage"
  | "webhooks:manage"
  | "integrations:manage"
  | "team:read"
  | "team:manage"
  | "audit:read";

const ALL_PERMISSIONS: WorkspacePermission[] = [
  "campaigns:read",
  "campaigns:write",
  "campaigns:send",
  "contacts:read",
  "contacts:write",
  "lists:write",
  "tags:write",
  "segments:write",
  "automations:read",
  "automations:write",
  "automations:manage",
  "templates:write",
  "forms:write",
  "landing:write",
  "analytics:read",
  "settings:read",
  "settings:write",
  "billing:manage",
  "api:manage",
  "webhooks:manage",
  "integrations:manage",
  "team:read",
  "team:manage",
  "audit:read",
];

/**
 * Workspace RBAC matrix.
 * Members can prepare audience/content but cannot send campaigns, manage billing/API/team, or change sender settings.
 */
export const WORKSPACE_ROLE_PERMISSIONS: Record<WorkspaceRole, WorkspacePermission[]> = {
  owner: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS,
  member: [
    "campaigns:read",
    "campaigns:write",
    "contacts:read",
    "contacts:write",
    "lists:write",
    "tags:write",
    "segments:write",
    "automations:read",
    "automations:write",
    "templates:write",
    "forms:write",
    "landing:write",
    "analytics:read",
    "settings:read",
    "team:read",
  ],
};

export function normalizeWorkspaceRole(role: string | null | undefined): WorkspaceRole {
  if (role === "owner" || role === "admin" || role === "member") return role;
  return "member";
}

export function hasWorkspacePermission(role: string | null | undefined, permission: WorkspacePermission) {
  const normalized = normalizeWorkspaceRole(role);
  return WORKSPACE_ROLE_PERMISSIONS[normalized].includes(permission);
}

export function listWorkspacePermissions(role: string | null | undefined) {
  return [...WORKSPACE_ROLE_PERMISSIONS[normalizeWorkspaceRole(role)]];
}
