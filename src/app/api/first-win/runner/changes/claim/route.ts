import { NextResponse } from "next/server";

import { claimChange, claimChangeSchema } from "@/lib/first-win/changes";
import { badInput, readBody, reply, runnerRoute } from "@/lib/first-win/http";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const body = await readBody(request, claimChangeSchema);
    if (!body) return badInput();
    const change = await claimChange(body);
    return change ? reply(change) : new NextResponse(null, { status: 204 });
  });
}
