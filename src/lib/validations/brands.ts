import { z } from "zod";

export const brandInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  fromName: z.string().trim().min(1, "Sender name is required").max(120),
  fromEmail: z.string().trim().email("Enter a valid sender email"),
  replyToEmail: z.string().trim().email("Enter a valid reply-to email").optional().nullable(),
  companyName: z.string().trim().max(160).optional().nullable(),
  mailingAddress: z.string().trim().max(500).optional().nullable(),
  isDefault: z.boolean().optional().default(false),
});

export const brandUpdateSchema = brandInputSchema.partial();

export type BrandInput = z.infer<typeof brandInputSchema>;
export type BrandUpdate = z.infer<typeof brandUpdateSchema>;