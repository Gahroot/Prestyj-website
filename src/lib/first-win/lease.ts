import { z } from "zod";

export const LEASE_MINUTES = 15;
export const MAX_ATTEMPTS = 2;

export function leaseExpiry(now: Date): Date {
  return new Date(now.getTime() + LEASE_MINUTES * 60_000);
}

/** A lease ran out: try again while an attempt is left, unless Nolan cancelled it. */
export function afterExpiredLease(build: {
  attempt: number;
  cancelRequested: boolean;
}): "booked" | "failed" {
  return !build.cancelRequested && build.attempt < MAX_ATTEMPTS ? "booked" : "failed";
}

export function maxBuildsPerDay(): number {
  const value = Number(process.env.FIRST_WIN_MAX_BUILDS_PER_DAY);
  return process.env.FIRST_WIN_MAX_BUILDS_PER_DAY && Number.isInteger(value) && value >= 0
    ? value
    : 3;
}

export function buildsEnabled(): boolean {
  return process.env.FIRST_WIN_BUILDS_ENABLED === "true";
}

const webUrl = z
  .string()
  .max(1000)
  .refine((value) => URL.canParse(value) && /^https?:$/.test(new URL(value).protocol), {
    message: "Must be a web address",
  });

export const claimBodySchema = z.object({ runnerId: z.string().trim().min(1).max(100) });
export const heartbeatBodySchema = z.object({
  stage: z.string().trim().min(1).max(100),
  note: z.string().max(1000).optional(),
});
export const checkResultSchema = z.object({
  check: z.string().max(4000),
  pass: z.boolean(),
  evidence: z.string().max(4000),
});
export type CheckResult = z.infer<typeof checkResultSchema>;
export const completeBodySchema = z.object({
  status: z.enum(["ready", "failed"]),
  summary: z.string().max(8000),
  checks: z.array(checkResultSchema).max(40),
  privateUrl: webUrl.optional(),
  error: z.string().max(4000).optional(),
});
export type Completion = z.infer<typeof completeBodySchema>;
export const publicUrlBodySchema = z.object({
  url: webUrl
    .refine((value) => value.startsWith("https://"), { message: "Must be https" })
    .nullable(),
});

const sameWords = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();

/** The pass checks with no passing result. A build is ready only when this is empty. */
export function unprovenChecks(
  passChecks: readonly string[],
  results: readonly CheckResult[],
): string[] {
  const failed = results.filter((result) => !result.pass).map((result) => result.check);
  const passed = new Set(
    results.filter((result) => result.pass).map((result) => sameWords(result.check)),
  );
  return [...new Set([...failed, ...passChecks.filter((check) => !passed.has(sameWords(check)))])];
}
