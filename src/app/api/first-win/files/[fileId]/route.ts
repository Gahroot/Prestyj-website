import type { NextRequest, NextResponse } from "next/server";

import { noSession, prospectChange, reply } from "@/lib/first-win/http";
import { removeFile } from "@/lib/first-win/prospect";
import { LIMITS } from "@/lib/first-win/rate-limit";
import { prospectView } from "@/lib/first-win/view";

export const runtime = "nodejs";

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> },
): Promise<NextResponse> {
  const { fileId } = await params;
  return prospectChange(request, LIMITS.upload, async (build) =>
    build ? reply({ view: prospectView(await removeFile(build, fileId)) }) : noSession(),
  );
}
