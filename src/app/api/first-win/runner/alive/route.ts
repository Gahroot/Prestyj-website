import type { NextResponse } from "next/server";

import { aliveSchema, saveAlive } from "@/lib/first-win/demos";
import { badInput, readBody, reply, runnerRoute } from "@/lib/first-win/http";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const body = await readBody(request, aliveSchema);
    if (!body) return badInput();
    await saveAlive(body);
    return reply({ ok: true });
  });
}
