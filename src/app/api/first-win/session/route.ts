import type { NextRequest, NextResponse } from "next/server";

import { clearSession, reply, sessionToken } from "@/lib/first-win/http";
import { findBuild } from "@/lib/first-win/prospect";
import { freshView, prospectView } from "@/lib/first-win/view";

export const runtime = "nodejs";

/** Where this visitor left off, so a refresh doesn't lose anything. */
export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const build = await findBuild(sessionToken(request));
    return reply({ view: build ? prospectView(build) : freshView() });
  } catch (error) {
    console.error("[first-win] resume failed:", error instanceof Error ? error.name : "unknown");
    return reply({ error: "Unavailable" }, 500);
  }
}

/** Start again. The old request is left for the clean-up. */
export async function DELETE(): Promise<NextResponse> {
  return clearSession(reply({ view: freshView() }));
}
