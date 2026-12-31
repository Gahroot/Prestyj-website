import { z } from "zod";

import type { Option } from "@/lib/first-win/interview";
import { plainLine } from "@/lib/first-win/text";

export const TEAM_SIZES = [
  { value: "1", label: "Just me" },
  { value: "2_10", label: "2 to 10" },
  { value: "11_50", label: "11 to 50" },
  { value: "51_200", label: "51 to 200" },
  { value: "over_200", label: "More than 200" },
] as const;
export const DECIDERS = [
  { value: "me", label: "I do" },
  { value: "shared", label: "I do, with others" },
  { value: "other", label: "Someone else" },
] as const;
export const TIMINGS = [
  { value: "now", label: "As soon as possible" },
  { value: "quarter", label: "In the next three months" },
  { value: "later", label: "Later than that" },
  { value: "looking", label: "Just looking for now" },
] as const;

export const optionLabel = (options: readonly Option[], value: string): string =>
  options.find((option) => option.value === value)?.label ?? value;

const values = <T extends readonly { value: string }[]>(options: T) =>
  options.map((option) => option.value) as [T[number]["value"], ...T[number]["value"][]];

const text = (max: number, message: string) =>
  z
    .string()
    .max(400)
    .transform((value) => plainLine(value, max))
    .refine((value) => value.length > 0, { message });

export const contactSchema = z.object({
  name: text(120, "Enter your name"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .refine((value) => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(value), {
      message: "Enter a valid work email",
    }),
  company: text(160, "Enter your company"),
  role: text(120, "Enter your role"),
  teamSize: z.enum(values(TEAM_SIZES), { message: "Choose your team size" }),
  decider: z.enum(values(DECIDERS), { message: "Choose who decides" }),
  timing: z.enum(values(TIMINGS), { message: "Choose when you'd want it" }),
  /** Honeypot. People never see it. */
  website: z.string().max(200).default(""),
});
export type Contact = z.infer<typeof contactSchema>;

export const attributionSchema = z
  .record(z.string().regex(/^pj_[a-z_]+$/), z.string().max(300))
  .default({});

const FREE_MAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "hotmail.co.uk",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "gmx.com",
  "zoho.com",
  "mail.com",
  "comcast.net",
  "att.net",
  "verizon.net",
  "sbcglobal.net",
]);

/** One free build per company: the email domain, or the whole address for free-mail. */
export function freeBuildKey(email: string): string {
  const address = email.trim().toLowerCase();
  const domain = address.slice(address.lastIndexOf("@") + 1);
  return FREE_MAIL.has(domain) ? address : domain;
}
