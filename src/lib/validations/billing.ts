import { z } from "zod";
import { API_PERMISSIONS } from "@/lib/api/permissions";
import { OUTBOUND_WEBHOOK_EVENTS } from "@/lib/webhooks/events";

export const checkoutSchema = z.object({
  planKey: z.enum(["starter", "growth", "pro", "business"]),
  interval: z.enum(["monthly", "yearly"]).default("monthly"),
  trial: z.boolean().optional(),
});

export const changePlanSchema = z.object({
  planKey: z.enum(["free", "starter", "growth", "pro", "business"]),
  interval: z.enum(["monthly", "yearly"]).default("monthly"),
});

export const startTrialSchema = z.object({
  planKey: z.enum(["starter", "growth", "pro", "business"]),
  days: z.number().int().min(1).max(90).optional(),
});

export const planUpdateSchema = z.object({
  planId: z.string().min(1),
  name: z.string().min(1).max(80).optional(),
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

export const apiKeyCreateSchema = z.object({
  name: z.string().min(1).max(80),
  permissions: z.array(z.enum(API_PERMISSIONS)).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

export const webhookCreateSchema = z.object({
  name: z.string().min(1).max(80),
  url: z.string().url(),
  events: z.array(z.enum(OUTBOUND_WEBHOOK_EVENTS)).min(1),
});

export const webhookUpdateSchema = z.object({
  webhookId: z.string().min(1),
  name: z.string().min(1).max(80).optional(),
  url: z.string().url().optional(),
  events: z.array(z.enum(OUTBOUND_WEBHOOK_EVENTS)).min(1).optional(),
  status: z.enum(["active", "paused", "disabled"]).optional(),
});

export const integrationSettingsSchema = z.object({
  provider: z.enum(["shopify", "woocommerce", "wordpress", "zapier", "google_sheets"]),
  config: z.record(z.string(), z.unknown()),
});
