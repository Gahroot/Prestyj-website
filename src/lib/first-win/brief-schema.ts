import { z } from "zod";

import { plainLine, withoutNever, withoutTechnology } from "@/lib/first-win/text";

/** A single cleaned line. Runs on model output and on prospect edits alike. */
const line = (max: number, message = "Fill this in") =>
  z
    .string()
    .max(4000)
    .transform((value) => plainLine(withoutTechnology(value), max))
    .refine((value) => value.length >= 2, { message });

const uniqueLines = (max: number, maxItems: number) =>
  z
    .array(z.string().max(4000))
    .max(30)
    .transform((items) => {
      const cleaned = items.map((item) => plainLine(withoutTechnology(item), max));
      const seen = new Set<string>();
      return cleaned
        .filter((item) => {
          const key = item.toLowerCase();
          if (item.length < 2 || seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .slice(0, maxItems);
    });

export const MIN_PASS_CHECKS = 3;
export const MAX_PASS_CHECKS = 6;

export const softwareSchema = z.object({
  name: z
    .string()
    .max(200)
    .transform((value) => plainLine(value, 80))
    .refine((value) => value.length >= 2, { message: "Enter the software's name" }),
  role: z.enum(["current", "legacy"]),
  exports: z
    .string()
    .max(1000)
    .transform((value) => plainLine(value, 200)),
});

export const firstWinPartSchema = z.object({
  title: line(110, "Give the first win a name"),
  who: line(140, "Say who will use it"),
  canDo: uniqueLines(240, 6).refine((items) => items.length > 0, {
    message: "Add at least one thing they can do",
  }),
  today: line(700, "Say how it gets done today"),
  neverDo: z.preprocess(
    (value) =>
      Array.isArray(value)
        ? value.map((item) => (typeof item === "string" ? withoutNever(item) : item))
        : value,
    uniqueLines(240, 6),
  ),
});

export const passChecksSchema = uniqueLines(240, MAX_PASS_CHECKS).refine(
  (items) => items.length >= MIN_PASS_CHECKS,
  { message: `Add at least ${MIN_PASS_CHECKS} things you'd need to see` },
);

export const laterWinsSchema = z
  .array(z.object({ title: line(140), why: line(240) }))
  .max(12)
  .transform((items) => items.slice(0, 6));

export const briefSchema = z.object({
  // A company's own name is never changed, only cleaned.
  company: z
    .string()
    .max(400)
    .transform((value) => plainLine(value, 160))
    .refine((value) => value.length > 0),
  oneLine: line(240),
  firstWin: firstWinPartSchema,
  passChecks: passChecksSchema,
  software: z.array(softwareSchema).max(8),
  laterWins: laterWinsSchema,
});
export type Brief = z.infer<typeof briefSchema>;

/** The parts a prospect may change before confirming. */
export const briefEditSchema = z.object({
  firstWin: firstWinPartSchema,
  passChecks: passChecksSchema,
});
export type BriefEdit = z.infer<typeof briefEditSchema>;

export const softwareListSchema = z
  .array(softwareSchema)
  .min(1, "Name at least one piece of software")
  .max(8);
