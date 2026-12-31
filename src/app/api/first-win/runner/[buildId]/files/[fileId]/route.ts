import type { NextResponse } from "next/server";

import { fileReply, leaseLost, leaseToken, reply, runnerRoute } from "@/lib/first-win/http";
import { readFile } from "@/lib/first-win/queue";

export const runtime = "nodejs";

/** Runner token and a live lease required. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ buildId: string; fileId: string }> },
): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const { buildId, fileId } = await params;
    const file = await readFile(buildId, fileId, leaseToken(request));
    if (file === "lease") return leaseLost();
    if (!file) return reply({ error: "Not found" }, 404);
    return fileReply(file);
  });
}
