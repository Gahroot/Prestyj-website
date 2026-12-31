import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { softwareListSchema } from "@/lib/first-win/brief-schema";
import { badInput, noSession, prospectChange, readBody, reply } from "@/lib/first-win/http";
import { saveSoftware } from "@/lib/first-win/prospect";
import { LIMITS } from "@/lib/first-win/rate-limit";
import { prospectView } from "@/lib/first-win/view";

export const runtime = "nodejs";

const bodySchema = z.object({ software: softwareListSchema });

export async function POST(request: NextRequest): Promise<NextResponse> {
  return prospectChange(request, LIMITS.answer, async (build) => {
    const body = await readBody(request, bodySchema);
    if (!body) return badInput();
    return build
      ? reply({ view: prospectView(await saveSoftware(build, body.software)) })
      : noSession();
  });
}
