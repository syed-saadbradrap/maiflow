import { z } from "zod";

export const templateInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(500).optional().nullable(),
  subject: z.string().trim().max(200).optional().nullable(),
  previewText: z.string().trim().max(250).optional().nullable(),
  category: z
    .enum([
      "newsletter",
      "promotional",
      "welcome",
      "announcement",
      "transactional",
      "simple",
      "custom",
    ])
    .default("custom"),
  editorJson: z.unknown(),
  htmlContent: z.string().default(""),
  thumbnailUrl: z.string().url().optional().nullable().or(z.literal("")),
});

export const templateUpdateSchema = templateInputSchema.partial();

export const designSaveSchema = z.object({
  editorJson: z.unknown(),
  htmlContent: z.string().min(1),
  textContent: z.string().optional().nullable(),
  subject: z.string().trim().max(200).optional().nullable(),
  previewText: z.string().trim().max(250).optional().nullable(),
  templateId: z.string().optional().nullable(),
});

export const testEmailSchema = z.object({
  toEmail: z.string().trim().email(),
  subject: z.string().trim().min(1).max(200),
  htmlContent: z.string().min(1),
});

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type TemplateInput = z.infer<typeof templateInputSchema>;
