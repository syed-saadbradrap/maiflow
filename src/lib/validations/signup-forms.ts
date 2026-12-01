import { z } from "zod";

export const signupFormInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  formType: z
    .enum(["embedded", "popup", "inline", "floating", "landing_page"])
    .default("embedded"),
  formJson: z.unknown(),
});

export const signupFormUpdateSchema = signupFormInputSchema.partial();

export const publicSignupSubmitSchema = z.object({
  email: z.string().trim().email().max(320),
  firstName: z.string().trim().max(120).optional().nullable(),
  lastName: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  customFields: z.record(z.string(), z.unknown()).optional(),
  consent: z.boolean().optional(),
  website: z.string().max(200).optional().nullable(), // honeypot
  captchaToken: z.string().max(4000).optional().nullable(),
  landingPageId: z.string().optional().nullable(),
});

export type SignupFormInput = z.infer<typeof signupFormInputSchema>;
export type PublicSignupSubmitInput = z.infer<typeof publicSignupSubmitSchema>;
