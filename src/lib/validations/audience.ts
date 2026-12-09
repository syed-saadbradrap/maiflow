import { z } from "zod";

export const contactStatuses = [
  "subscribed",
  "unsubscribed",
  "bounced",
  "cleaned",
  "pending",
  "complained",
  "suppressed",
] as const;

export const consentStatuses = ["unknown", "opted_in", "opted_out", "pending"] as const;

export const contactFieldKeys = [
  "email",
  "firstName",
  "lastName",
  "phone",
  "company",
  "address",
  "birthday",
  "source",
  "consentStatus",
  "consentSource",
  "consentAt",
  "status",
  "customFields",
] as const;

const emailSchema = z.string().trim().email("Enter a valid email address").transform((v) => v.toLowerCase());

export const contactInputSchema = z.object({
  email: emailSchema,
  firstName: z.string().trim().max(100).optional().nullable(),
  lastName: z.string().trim().max(100).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  company: z.string().trim().max(160).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  birthday: z.string().trim().optional().nullable(),
  source: z.string().trim().max(120).optional().nullable(),
  status: z.enum(contactStatuses).optional(),
  consentStatus: z.enum(consentStatuses).optional(),
  consentSource: z.string().trim().max(120).optional().nullable(),
  consentAt: z.string().trim().optional().nullable(),
  customFields: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  tagIds: z.array(z.string().min(1)).optional(),
  listIds: z.array(z.string().min(1)).optional(),
  note: z.string().trim().max(5000).optional().nullable(),
});

export const contactUpdateSchema = contactInputSchema.partial().extend({
  email: emailSchema.optional(),
});

export const contactListQuerySchema = z.object({
  q: z.string().trim().max(200).optional().default(""),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(25),
  sort: z
    .enum(["createdAt", "email", "firstName", "lastName", "company", "lastActivityAt", "status"])
    .optional()
    .default("createdAt"),
  order: z.enum(["asc", "desc"]).optional().default("desc"),
  status: z.enum(contactStatuses).optional(),
  consentStatus: z.enum(consentStatuses).optional(),
  tagId: z.string().optional(),
  listId: z.string().optional(),
  segmentId: z.string().optional(),
  suppressed: z.enum(["true", "false"]).optional(),
});

export const bulkContactActionSchema = z.object({
  contactIds: z.array(z.string().min(1)).min(1).max(500),
  tagIds: z.array(z.string().min(1)).optional(),
  listIds: z.array(z.string().min(1)).optional(),
});

export const listInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
});

export const tagInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  color: z
    .string()
    .trim()
    .regex(/^#([0-9a-fA-F]{6})$/, "Use a hex color like #16a34a")
    .optional()
    .default("#16a34a"),
});

export const segmentOperatorSchema = z.enum(["and", "or"]);
export const segmentConditionOpSchema = z.enum([
  "eq",
  "neq",
  "contains",
  "not_contains",
  "starts_with",
  "ends_with",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "not_in",
  "is_set",
  "is_not_set",
]);

export type SegmentConditionOp = z.infer<typeof segmentConditionOpSchema>;

export const segmentConditionSchema: z.ZodTypeAny = z.lazy(() =>
  z.union([
    z.object({
      field: z.string().min(1),
      op: segmentConditionOpSchema,
      value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]).optional(),
    }),
    z.object({
      operator: segmentOperatorSchema,
      conditions: z.array(segmentConditionSchema).min(1),
    }),
  ]),
);

export const segmentRulesSchema = z.object({
  operator: segmentOperatorSchema.default("and"),
  conditions: z.array(segmentConditionSchema).min(1),
});

export const segmentInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  rules: segmentRulesSchema,
});

export const noteInputSchema = z.object({
  body: z.string().trim().min(1).max(5000),
});

export const importMappingSchema = z.record(z.string(), z.string().nullable());

export const importOptionsSchema = z.object({
  listId: z.string().optional().nullable(),
  tagIds: z.array(z.string()).optional().default([]),
  source: z.string().trim().max(120).optional().default("csv_import"),
  consentStatus: z.enum(consentStatuses).optional().default("pending"),
  consentSource: z.string().trim().max(120).optional().default("csv_import"),
  updateExisting: z.boolean().optional().default(true),
  skipInvalid: z.boolean().optional().default(true),
});

export const CONTACT_IMPORT_FIELDS = [
  { key: "email", label: "Email", required: true },
  { key: "firstName", label: "First name", required: false },
  { key: "lastName", label: "Last name", required: false },
  { key: "phone", label: "Phone", required: false },
  { key: "company", label: "Company", required: false },
  { key: "address", label: "Address", required: false },
  { key: "birthday", label: "Birthday", required: false },
  { key: "source", label: "Source", required: false },
  { key: "consentStatus", label: "Consent status", required: false },
  { key: "consentSource", label: "Consent source", required: false },
  { key: "consentAt", label: "Consent date", required: false },
  { key: "status", label: "Status", required: false },
] as const;

export type ContactInput = z.infer<typeof contactInputSchema>;
export type ContactUpdateInput = z.infer<typeof contactUpdateSchema>;
export type ContactListQuery = z.infer<typeof contactListQuerySchema>;
export type SegmentRules = z.infer<typeof segmentRulesSchema>;
