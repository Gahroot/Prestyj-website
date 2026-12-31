import type { NextResponse } from "next/server";

import {
  badInput,
  leaseLost,
  leaseToken,
  readBody,
  reply,
  runnerRoute,
} from "@/lib/first-win/http";
import { completeBodySchema } from "@/lib/first-win/lease";
import { completeBuild } from "@/lib/first-win/queue";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ buildId: string }> },
): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const body = await readBody(request, completeBodySchema);
    if (!body) return badInput();
    const result = await completeBuild((await params).buildId, leaseToken(request), body);
    if (result.ok) return reply({ ok: true, status: result.status });
    if (result.reason === "lease") return leaseLost();
    return reply({ error: "Not every pass check passed", checks: result.checks }, 422);
  });
}
