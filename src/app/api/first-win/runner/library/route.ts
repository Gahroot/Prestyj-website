import type { NextResponse } from "next/server";

import { badInput, readBody, reply, runnerRoute } from "@/lib/first-win/http";
import {
  approvedParts,
  learnedSchema,
  MAX_LEARNED_BYTES,
  saveLearned,
} from "@/lib/first-win/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  return runnerRoute(request, async () => reply({ parts: await approvedParts() }));
}

export async function POST(request: Request): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const body = await readBody(request, learnedSchema, MAX_LEARNED_BYTES);
    if (!body) return badInput();
    if (!(await saveLearned(body))) return reply({ error: "Not found" }, 404);
    return reply({ ok: true });
  });
}
