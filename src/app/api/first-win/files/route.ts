import type { NextRequest, NextResponse } from "next/server";

import { MAX_FILE_BYTES } from "@/lib/first-win/file-rules";
import { checkFile } from "@/lib/first-win/files";
import { badInput, noSession, prospectChange, reply } from "@/lib/first-win/http";
import { addFile } from "@/lib/first-win/prospect";
import { LIMITS } from "@/lib/first-win/rate-limit";
import { plainLine } from "@/lib/first-win/text";
import { prospectView } from "@/lib/first-win/view";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Room for the form around a 4 MB file. */
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 32 * 1024;

/** One file per request, checked by name, size and content before it is stored. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  return prospectChange(request, LIMITS.upload, async (build) => {
    if (!build) return noSession();
    if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) {
      return reply({ error: "That file is over 4 MB." }, 413);
    }
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return badInput();
    }
    const file = form.get("file");
    const about = form.get("about");
    if (!(file instanceof File) || form.getAll("file").length !== 1) return badInput();
    if (form.get("consent") !== "yes") {
      return reply({ error: "Tick the box to say you're allowed to share it." }, 400);
    }
    if (file.size > MAX_FILE_BYTES) return reply({ error: "That file is over 4 MB." }, 413);
    const data = Buffer.from(await file.arrayBuffer());
    const checked = checkFile(file.name, data);
    if (!checked.ok) return reply({ error: checked.error }, 400);
    const next = await addFile(
      build,
      checked.file,
      data,
      typeof about === "string" ? plainLine(about, 200) : "",
    );
    return reply({ view: prospectView(next) });
  });
}
