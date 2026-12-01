import { z } from "zod";
import { QUEUE_NAMES } from "@/lib/queue";

export const adminUserSearchSchema = z.object({
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  suspended: z.enum(["true", "false"]).optional(),
  platformRole: z.enum(["none", "support", "admin", "super_admin"]).optional(),
});

export const suspendUserSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().max(500).optional(),
});

export const setPlatformRoleSchema = z.object({
  userId: z.string().min(1),
  platformRole: z.enum(["none", "support", "admin", "super_admin"]),
});

export const setMemberRoleSchema = z.object({
  organizationId: z.string().min(1),
  userId: z.string().min(1),
  role: z.enum(["owner", "admin", "member"]),
});

export const orgSearchSchema = z.object({
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

export const suspendOrgSchema = z.object({
  organizationId: z.string().min(1),
  reason: z.string().max(500).optional(),
});

export const adminPlanCreateSchema = z.object({
  key: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  description: z.string().max(500).nullable().optional(),
  monthlyPriceCents: z.number().int().min(0).optional(),
  yearlyPriceCents: z.number().int().min(0).optional(),
  contactLimit: z.number().int().min(0).optional(),
  emailLimit: z.number().int().min(0).optional(),
  teamMemberLimit: z.number().int().min(1).optional(),
  automationLimit: z.number().int().min(0).optional(),
  campaignLimit: z.number().int().min(0).optional(),
  features: z.array(z.string()).optional(),
  stripePriceIdMonthly: z.string().nullable().optional(),
  stripePriceIdYearly: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export const adminPlanUpdateSchema = adminPlanCreateSchema
  .omit({ key: true })
  .extend({ planId: z.string().min(1) });

export const retryJobSchema = z.object({
  queueName: z.enum([
    QUEUE_NAMES.emailSend,
    QUEUE_NAMES.campaignDispatch,
    QUEUE_NAMES.contactImport,
    QUEUE_NAMES.automation,
    QUEUE_NAMES.outboundWebhook,
  ]),
  jobId: z.string().min(1),
});

export const retryQueueSchema = z.object({
  queueName: z.enum([
    QUEUE_NAMES.emailSend,
    QUEUE_NAMES.campaignDispatch,
    QUEUE_NAMES.contactImport,
    QUEUE_NAMES.automation,
    QUEUE_NAMES.outboundWebhook,
  ]),
  limit: z.number().int().min(1).max(100).optional(),
});

export const abuseReportCreateSchema = z.object({
  subject: z.string().min(1).max(200),
  details: z.string().max(5000).optional(),
  organizationId: z.string().optional(),
  contactId: z.string().optional(),
  reporterEmail: z.string().email().optional(),
});

export const abuseReportResolveSchema = z.object({
  reportId: z.string().min(1),
  resolution: z.string().min(1).max(2000),
  status: z.enum(["resolved", "dismissed"]).optional(),
});
