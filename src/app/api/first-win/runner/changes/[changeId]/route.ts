import type { NextResponse } from "next/server";

import { changeReportSchema, reportChange } from "@/lib/first-win/changes";
import { badInput, leaseLost, readBody, reply, runnerRoute } from "@/lib/first-win/http";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ changeId: string }> },
): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const body = await readBody(request, changeReportSchema);
    if (!body) return badInput();
    const result = await reportChange((await params).changeId, body);
    if (result === "lost") return leaseLost();
    if (result === "unproven") return reply({ error: "Not every check passed" }, 422);
    return reply({ ok: true });
  });
}
