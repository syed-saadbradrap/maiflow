import { z } from "zod";

export const audienceConfigSchema = z.object({
  listIds: z.array(z.string()).default([]),
  segmentIds: z.array(z.string()).default([]),
  tagIds: z.array(z.string()).default([]),
  excludeListIds: z.array(z.string()).default([]),
  includeAllSubscribed: z.boolean().default(false),
});

export const campaignInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  subject: z.string().trim().min(1).max(200),
  previewText: z.string().trim().max(250).optional().nullable(),
  fromName: z.string().trim().min(1).max(120),
  fromEmail: z.string().trim().email(),
  replyToEmail: z.string().trim().email().optional().nullable(),
  htmlContent: z.string().trim().min(1),
  textContent: z.string().trim().optional().nullable(),
  editorJson: z.unknown().optional().nullable(),
  templateId: z.string().optional().nullable(),
  audienceConfig: audienceConfigSchema,
  timezone: z.string().trim().min(1).max(64).default("UTC"),
  scheduledAt: z.string().datetime({ offset: true }).optional().nullable(),
  providerConfigId: z.string().optional().nullable(),
  brandId: z.string().optional().nullable(),
});

export const campaignUpdateSchema = campaignInputSchema.partial();

export const scheduleCampaignSchema = z.object({
  scheduledAt: z.string().datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(64).default("UTC"),
});

export const confirmSendSchema = z.object({
  confirmationText: z.literal("SEND"),
  providerConfigId: z.string().optional().nullable(),
});

export const providerConfigSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(["development", "smtp", "ses"]),
  isDefault: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  rateLimitPerSecond: z.number().int().min(1).max(100).optional().default(10),
  dailyLimit: z.number().int().min(1).optional().nullable(),
  config: z.record(z.string(), z.unknown()).optional().default({}),
  secrets: z.record(z.string(), z.unknown()).optional(),
});

export const smtpSecretsSchema = z.object({
  host: z.string().min(1),
  port: z.coerce.number().int().min(1).max(65535),
  username: z.string().optional(),
  password: z.string().optional(),
  encryption: z.enum(["none", "tls", "ssl"]).default("tls"),
});

export const sesSecretsSchema = z.object({
  region: z.string().min(1),
  accessKeyId: z.string().min(1),
  secretAccessKey: z.string().min(1),
  configurationSetName: z.string().optional(),
});

export type AudienceConfig = z.infer<typeof audienceConfigSchema>;
export type CampaignInput = z.infer<typeof campaignInputSchema>;
