import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";

export type Limit = { name: string; max: number; seconds: number };

export const LIMITS = {
  start: { name: "start", max: 10, seconds: 86_400 },
  answer: { name: "answer", max: 150, seconds: 3_600 },
  modelCall: { name: "model", max: 60, seconds: 86_400 },
  contactIp: { name: "contact-ip", max: 15, seconds: 86_400 },
  contactEmail: { name: "contact-email", max: 5, seconds: 86_400 },
  upload: { name: "upload", max: 40, seconds: 3_600 },
  booking: { name: "booking", max: 30, seconds: 3_600 },
} as const satisfies Record<string, Limit>;

/** Vercel overwrites x-forwarded-for, so its first entry is the real visitor. */
export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

/** Counts one use. False once the limit is passed. Only a hash of the IP or email is stored. */
export async function withinLimit(limit: Limit, who: string, now = new Date()): Promise<boolean> {
  const windowMs = limit.seconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const key = `${limit.name}:${createHash("sha256").update(who).digest("hex").slice(0, 40)}`;
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "first_win_rate_limits" ("key", "window_start", "count")
    VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "window_start")
    DO UPDATE SET "count" = "first_win_rate_limits"."count" + 1
    RETURNING "count"`;
  return (rows[0]?.count ?? 1) <= limit.max;
}
