import type { NextResponse } from "next/server";
import { z } from "zod";

import { ADMIN_ACTIONS, runAdminAction } from "@/lib/first-win/admin";
import { changeTextSchema, requestChange } from "@/lib/first-win/changes";
import { listDemos } from "@/lib/first-win/demos";
import { badInput, ownerRoute, readBody, reply } from "@/lib/first-win/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ id: z.string().min(1).max(100), action: z.literal("change"), text: changeTextSchema }),
  z.object({ id: z.string().min(1).max(100), action: z.enum(ADMIN_ACTIONS) }),
]);

/** Used by `npm run demos`. */
export async function GET(request: Request): Promise<NextResponse> {
  return ownerRoute(request, async () => reply({ demos: await listDemos() }));
}

export async function POST(request: Request): Promise<NextResponse> {
  return ownerRoute(request, async () => {
    const body = await readBody(request, bodySchema);
    if (!body) return badInput();
    const result =
      body.action === "change"
        ? await requestChange(body.id, body.text)
        : await runAdminAction(body.id, body.action);
    if (result === "not_found") return reply({ error: "Not found" }, 404);
    if (result === "refused") return reply({ error: "That demo can't do that right now." }, 409);
    return reply({ ok: true });
  });
}
