import { Prisma, type Prisma as PrismaTypes } from "@prisma/client";
import { ValidationError } from "@/lib/errors";
import type { SegmentRules } from "@/lib/validations/audience";

type ConditionLeaf = {
  field: string;
  op: string;
  value?: string | number | boolean | string[] | null;
};

type ConditionGroup = {
  operator: "and" | "or";
  conditions: Array<ConditionLeaf | ConditionGroup>;
};

function isGroup(node: ConditionLeaf | ConditionGroup): node is ConditionGroup {
  return "operator" in node && "conditions" in node;
}

function stringValue(value: ConditionLeaf["value"]) {
  if (value === null || value === undefined) return "";
  return String(value);
}

function arrayValue(value: ConditionLeaf["value"]) {
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined || value === "") return [];
  return [String(value)];
}

function buildLeaf(condition: ConditionLeaf): PrismaTypes.ContactWhereInput {
  const { field, op, value } = condition;

  if (
    field === "email" ||
    field === "firstName" ||
    field === "lastName" ||
    field === "company" ||
    field === "phone" ||
    field === "source" ||
    field === "address"
  ) {
    const key = field;
    switch (op) {
      case "eq":
        return { [key]: stringValue(value) };
      case "neq":
        return { NOT: { [key]: stringValue(value) } };
      case "contains":
        return { [key]: { contains: stringValue(value), mode: "insensitive" } };
      case "not_contains":
        return { NOT: { [key]: { contains: stringValue(value), mode: "insensitive" } } };
      case "starts_with":
        return { [key]: { startsWith: stringValue(value), mode: "insensitive" } };
      case "ends_with":
        return { [key]: { endsWith: stringValue(value), mode: "insensitive" } };
      case "is_set":
        return { AND: [{ [key]: { not: null } }, { NOT: { [key]: "" } }] };
      case "is_not_set":
        return { OR: [{ [key]: null }, { [key]: "" }] };
      default:
        throw new ValidationError(`Unsupported operator ${op} for ${field}`);
    }
  }

  if (field === "status" || field === "consentStatus") {
    switch (op) {
      case "eq":
        return { [field]: stringValue(value) };
      case "neq":
        return { NOT: { [field]: stringValue(value) } };
      case "in":
        return { [field]: { in: arrayValue(value) } };
      case "not_in":
        return { NOT: { [field]: { in: arrayValue(value) } } };
      default:
        throw new ValidationError(`Unsupported operator ${op} for ${field}`);
    }
  }

  if (field === "suppressed") {
    const boolValue = value === true || value === "true";
    if (op === "eq") return { suppressed: boolValue };
    if (op === "neq") return { suppressed: !boolValue };
    throw new ValidationError(`Unsupported operator ${op} for suppressed`);
  }

  if (field === "createdAt" || field === "lastActivityAt" || field === "consentAt" || field === "birthday") {
    const date = new Date(stringValue(value));
    if (Number.isNaN(date.getTime()) && op !== "is_set" && op !== "is_not_set") {
      throw new ValidationError(`Invalid date for ${field}`);
    }
    switch (op) {
      case "eq":
        return { [field]: date };
      case "gt":
        return { [field]: { gt: date } };
      case "gte":
        return { [field]: { gte: date } };
      case "lt":
        return { [field]: { lt: date } };
      case "lte":
        return { [field]: { lte: date } };
      case "is_set":
        return { [field]: { not: null } };
      case "is_not_set":
        return { [field]: null };
      default:
        throw new ValidationError(`Unsupported operator ${op} for ${field}`);
    }
  }

  if (field === "tag" || field === "tags") {
    const ids = arrayValue(value);
    switch (op) {
      case "in":
      case "eq":
        return { tagAssignments: { some: { tagId: { in: ids } } } };
      case "not_in":
      case "neq":
        return { tagAssignments: { none: { tagId: { in: ids } } } };
      case "is_set":
        return { tagAssignments: { some: {} } };
      case "is_not_set":
        return { tagAssignments: { none: {} } };
      default:
        throw new ValidationError(`Unsupported operator ${op} for tags`);
    }
  }

  if (field === "list" || field === "lists") {
    const ids = arrayValue(value);
    switch (op) {
      case "in":
      case "eq":
        return { listMemberships: { some: { listId: { in: ids } } } };
      case "not_in":
      case "neq":
        return { listMemberships: { none: { listId: { in: ids } } } };
      case "is_set":
        return { listMemberships: { some: {} } };
      case "is_not_set":
        return { listMemberships: { none: {} } };
      default:
        throw new ValidationError(`Unsupported operator ${op} for lists`);
    }
  }

  if (field.startsWith("custom.")) {
    const customKey = field.slice("custom.".length);
    switch (op) {
      case "eq":
        return {
          customFields: {
            path: [customKey],
            equals: value as PrismaTypes.InputJsonValue,
          },
        };
      case "neq":
        return {
          NOT: {
            customFields: {
              path: [customKey],
              equals: value as PrismaTypes.InputJsonValue,
            },
          },
        };
      case "is_set":
        return {
          customFields: {
            path: [customKey],
            not: Prisma.DbNull,
          },
        };
      case "is_not_set":
        return {
          OR: [{ customFields: { equals: Prisma.DbNull } }, { customFields: { path: [customKey], equals: Prisma.DbNull } }],
        };
      default:
        throw new ValidationError(`Unsupported operator ${op} for custom fields`);
    }
  }

  if (field === "engagement.opens" || field === "engagement.clicks" || field === "engagement.unsubscribes") {
    const type =
      field === "engagement.opens" ? "opened" : field === "engagement.clicks" ? "clicked" : "unsubscribed";
    const count = Number(value ?? 0);
    switch (op) {
      case "gte":
      case "gt":
        return { events: { some: { type } } };
      case "eq":
        if (count === 0) return { events: { none: { type } } };
        return { events: { some: { type } } };
      case "is_set":
        return { events: { some: { type } } };
      case "is_not_set":
        return { events: { none: { type } } };
      default:
        throw new ValidationError(`Unsupported operator ${op} for engagement`);
    }
  }

  throw new ValidationError(`Unsupported segment field: ${field}`);
}

function buildNode(node: ConditionLeaf | ConditionGroup): PrismaTypes.ContactWhereInput {
  if (isGroup(node)) {
    const parts = node.conditions.map(buildNode);
    if (node.operator === "or") return { OR: parts };
    return { AND: parts };
  }
  return buildLeaf(node);
}

export function segmentRulesToWhere(
  organizationId: string,
  rules: SegmentRules,
): PrismaTypes.ContactWhereInput {
  const root = buildNode(rules as ConditionGroup);
  return {
    organizationId,
    AND: [root],
  };
}
