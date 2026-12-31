import type { NextResponse } from "next/server";

import { cleanUp } from "@/lib/first-win/cleanup";
import { reply } from "@/lib/first-win/http";
import { hasBearer } from "@/lib/first-win/tokens";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Clean-up and call warnings, every 15 minutes so a late warning still helps. Vercel Cron sends CRON_SECRET as a bearer token. */
export async function GET(request: Request): Promise<NextResponse> {
  if (!hasBearer(request, process.env.CRON_SECRET)) return reply({ error: "Unauthorized" }, 401);
  try {
    return reply({ ok: true, ...(await cleanUp()) });
  } catch (error) {
    console.error("[first-win] clean-up failed:", error instanceof Error ? error.name : "unknown");
    return reply({ error: "Server error" }, 500);
  }
}
