import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { bookingUidSchema } from "@/lib/first-win/booking";
import { badInput, noSession, prospectChange, readBody, reply } from "@/lib/first-win/http";
import { reportBooking } from "@/lib/first-win/prospect";
import { LIMITS } from "@/lib/first-win/rate-limit";
import { prospectView } from "@/lib/first-win/view";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Null checks the booking they already reported again. */
const bodySchema = z.object({ uid: bookingUidSchema.nullable() });

/** The browser says a call was booked. Nothing is queued until Cal.com confirms it. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  return prospectChange(request, LIMITS.booking, async (build) => {
    const body = await readBody(request, bodySchema);
    if (!body) return badInput();
    if (!build) return noSession();
    const result = await reportBooking(build, body.uid);
    return reply({
      view: prospectView(result.build),
      newlyBooked: result.newlyBooked,
      message: result.message,
    });
  });
}
