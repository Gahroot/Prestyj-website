import { NextResponse } from "next/server";

import { badInput, readBody, reply, runnerRoute } from "@/lib/first-win/http";
import { claimBodySchema } from "@/lib/first-win/lease";
import { claimNextBuild } from "@/lib/first-win/queue";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const body = await readBody(request, claimBodySchema);
    if (!body) return badInput();
    const claim = await claimNextBuild(body.runnerId);
    return claim ? reply(claim) : new NextResponse(null, { status: 204 });
  });
}
