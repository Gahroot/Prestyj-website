import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { attributionSchema, contactSchema } from "@/lib/first-win/contact";
import { badInput, noSession, prospectChange, readBody, reply } from "@/lib/first-win/http";
import { saveContact } from "@/lib/first-win/prospect";
import { LIMITS, withinLimit } from "@/lib/first-win/rate-limit";
import { prospectView } from "@/lib/first-win/view";

export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.object({ contact: contactSchema, attribution: attributionSchema });

/** Saves who they are, writes the brief and decides whether they get a free build. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  return prospectChange(request, LIMITS.contactIp, async (build, ip) => {
    const body = await readBody(request, bodySchema);
    // The hidden field is only ever filled in by bots.
    if (!body || body.contact.website) return badInput();
    if (!build) return noSession();
    if (!(await withinLimit(LIMITS.contactEmail, body.contact.email))) {
      return reply(
        { error: "That email has been used a few times today. Try again tomorrow." },
        429,
      );
    }
    const saved = await saveContact(build, body.contact, body.attribution, ip);
    return reply({ view: prospectView(saved.build), newLead: saved.newLead });
  });
}
