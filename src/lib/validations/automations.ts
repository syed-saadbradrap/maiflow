import { z } from "zod";

export const automationInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500).optional().nullable(),
  triggerType: z.string().trim().min(1).max(80).default("manual"),
  triggerConfig: z.record(z.string(), z.unknown()).optional().nullable(),
  workflowJson: z.unknown(),
  timezone: z.string().trim().min(1).max(64).default("UTC"),
  allowReentry: z.boolean().optional().default(false),
  exitOnUnsubscribe: z.boolean().optional().default(true),
  maxStepsPerRun: z.number().int().min(1).max(500).optional().default(100),
});

export const automationUpdateSchema = automationInputSchema.partial();

export const enrollContactSchema = z.object({
  contactId: z.string().min(1),
  triggerKey: z.string().trim().min(1).max(200).optional(),
});

export type AutomationInput = z.infer<typeof automationInputSchema>;
