/**
 * Validation schema for the generic /contact form.
 *
 * Used by both the client form (`src/components/sections/contact/contact-form.tsx`)
 * and the server route (`src/app/api/contact/route.ts`) so the contract stays in sync.
 */

import z from "zod";

/**
 * The words beside the text-message box. The CRM stores them with the person's
 * permission, so the form and the server must use this one copy.
 */
export const TEXT_CONSENT_WORDING =
  "I agree to receive recurring informational and marketing text messages from PRESTYJ at the phone number above. Consent is not a condition of purchase. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help.";

const contactFields = z.object({
  name: z.string().trim().min(2, "Name is required").max(200, "Name is too long"),
  email: z
    .string()
    .trim()
    .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter your work email"),
  // Phone is optional — submitter may prefer email-only contact.
  phone: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^1?\d{10}$/.test(v.replace(/\D/g, "")),
      "Enter a 10-digit phone number",
    )
    .optional(),
  textConsent: z.boolean().default(false),
  message: z
    .string()
    .trim()
    .min(10, "Tell us a bit more (10+ characters)")
    .max(4000, "Message is too long"),
  // Honeypot — bots fill hidden fields, humans don't.
  website: z.string().max(0).optional().or(z.literal("")),
});

export const contactSchema = contactFields.refine((v) => !v.textConsent || Boolean(v.phone), {
  path: ["phone"],
  message: "Add your phone number, or untick the text message box",
});

export type ContactInput = z.input<typeof contactSchema>;
