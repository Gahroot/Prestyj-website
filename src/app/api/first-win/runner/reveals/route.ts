import type { NextResponse } from "next/server";

import { badInput, readBody, reply, runnerRoute } from "@/lib/first-win/http";
import { claimBodySchema } from "@/lib/first-win/lease";
import { revealRequests } from "@/lib/first-win/queue";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const body = await readBody(request, claimBodySchema);
    return body ? reply(await revealRequests(body.runnerId)) : badInput();
  });
}
