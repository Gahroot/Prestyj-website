import type { NextResponse } from "next/server";

import {
  badInput,
  leaseLost,
  leaseToken,
  readBody,
  reply,
  runnerRoute,
} from "@/lib/first-win/http";
import { heartbeatBodySchema } from "@/lib/first-win/lease";
import { heartbeat } from "@/lib/first-win/queue";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ buildId: string }> },
): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const body = await readBody(request, heartbeatBodySchema);
    if (!body) return badInput();
    const beat = await heartbeat((await params).buildId, leaseToken(request), body);
    return beat ? reply({ ok: true, cancel: beat.cancel }) : leaseLost();
  });
}
