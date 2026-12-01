import { z } from "zod";

export const landingPageInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase letters, numbers, and hyphens"),
  pageJson: z.unknown(),
  seoTitle: z.string().trim().max(160).optional().nullable(),
  metaDescription: z.string().trim().max(320).optional().nullable(),
  ogImage: z.string().trim().url().max(500).optional().nullable().or(z.literal("")),
  signupFormId: z.string().optional().nullable(),
});

export const landingPageUpdateSchema = landingPageInputSchema.partial();

export type LandingPageInput = z.infer<typeof landingPageInputSchema>;
