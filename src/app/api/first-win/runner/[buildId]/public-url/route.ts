import type { NextResponse } from "next/server";

import { badInput, readBody, reply, runnerRoute } from "@/lib/first-win/http";
import { publicUrlBodySchema } from "@/lib/first-win/lease";
import { setPublicUrl } from "@/lib/first-win/queue";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ buildId: string }> },
): Promise<NextResponse> {
  return runnerRoute(request, async () => {
    const body = await readBody(request, publicUrlBodySchema);
    if (!body) return badInput();
    const result = await setPublicUrl((await params).buildId, body.url);
    if (result === "not_found") return reply({ error: "Not found" }, 404);
    if (result === "refused") return reply({ error: "Reveal was not requested" }, 409);
    return reply({ ok: true });
  });
}
