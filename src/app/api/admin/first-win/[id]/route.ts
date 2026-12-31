import type { NextRequest, NextResponse } from "next/server";

import { isAdminAuthed } from "@/lib/admin-auth";
import { adminActionSchema, runAdminAction } from "@/lib/first-win/admin";
import { badInput, readBody, reply } from "@/lib/first-win/http";

export const runtime = "nodejs";

/** One route for every admin button, so none of them can miss the sign-in check. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  if (!(await isAdminAuthed())) return reply({ error: "Unauthorized" }, 401);
  const body = await readBody(request, adminActionSchema);
  if (!body) return badInput();
  try {
    const result = await runAdminAction((await params).id, body.action);
    if (result === "not_found") return reply({ error: "Not found" }, 404);
    if (result === "refused") {
      return reply({ error: "That request has moved on. Refresh to see where it is." }, 409);
    }
    return reply({ ok: true });
  } catch (error) {
    console.error(
      "[first-win] admin action failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return reply({ error: "Server error" }, 500);
  }
}
