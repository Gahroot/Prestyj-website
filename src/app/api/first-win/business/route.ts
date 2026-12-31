import type { NextResponse } from "next/server";

import { business, businessSchema, saveCall, saveEntry } from "@/lib/first-win/business";
import { badInput, ownerRoute, readBody, reply } from "@/lib/first-win/http";
import { judgePart, readPart } from "@/lib/first-win/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Used by `npm run business`. */
export async function GET(request: Request): Promise<NextResponse> {
  return ownerRoute(request, async () => {
    const query = new URL(request.url).searchParams;
    const wanted = query.get("part");
    if (wanted) {
      const part = await readPart(wanted);
      return part ? reply({ part }) : reply({ error: "No part with that id." }, 404);
    }
    const days = Number(query.get("days") ?? 30);
    return reply(await business(Number.isFinite(days) && days > 0 ? days : 30));
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  return ownerRoute(request, async () => {
    const body = await readBody(request, businessSchema);
    if (!body) return badInput();
    if (body.action === "entry") {
      await saveEntry(body);
      return reply({ ok: true });
    }
    const found =
      body.action === "part"
        ? await judgePart(body.id, body.status)
        : await saveCall(body.id, body.action === "note" ? { note: body.note } : body);
    return found ? reply({ ok: true }) : reply({ error: "Not found" }, 404);
  });
}
