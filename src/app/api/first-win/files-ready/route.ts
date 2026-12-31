import type { NextRequest, NextResponse } from "next/server";

import { noSession, prospectChange, reply } from "@/lib/first-win/http";
import { finishFiles } from "@/lib/first-win/prospect";
import { LIMITS } from "@/lib/first-win/rate-limit";
import { prospectView } from "@/lib/first-win/view";

export const runtime = "nodejs";

export async function POST(request: NextRequest): Promise<NextResponse> {
  return prospectChange(request, LIMITS.answer, async (build) =>
    build ? reply({ view: prospectView(await finishFiles(build)) }) : noSession(),
  );
}
