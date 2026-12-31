import type { NextResponse } from "next/server";

import { readChangeFile } from "@/lib/first-win/changes";
import { fileReply, reply, runnerRoute } from "@/lib/first-win/http";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ changeId: string; fileId: string }> },
): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const { changeId, fileId } = await params;
    const file = await readChangeFile(changeId, fileId);
    return file ? fileReply(file) : reply({ error: "Not found" }, 404);
  });
}
