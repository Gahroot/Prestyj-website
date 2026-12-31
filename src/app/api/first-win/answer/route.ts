import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { badInput, prospectChange, readBody, reply, setSession } from "@/lib/first-win/http";
import { MAX_ANSWER_LENGTH } from "@/lib/first-win/interview";
import { answerQuestion, startBuild } from "@/lib/first-win/prospect";
import { LIMITS, withinLimit } from "@/lib/first-win/rate-limit";
import { prospectView } from "@/lib/first-win/view";

export const runtime = "nodejs";
export const maxDuration = 30;

const bodySchema = z.object({
  answer: z.string().max(MAX_ANSWER_LENGTH * 2),
  turn: z.number().int().min(1).max(40),
});

/** Saves one answer and returns the next question. The first answer starts the request. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  return prospectChange(request, LIMITS.answer, async (build, ip) => {
    const body = await readBody(request, bodySchema);
    if (!body) return badInput();
    if (build) return reply({ view: prospectView(await answerQuestion(build, body, ip)) });
    if (!(await withinLimit(LIMITS.start, ip))) {
      return reply({ error: "Too many tries today. Email hello@prestyj.com instead." }, 429);
    }
    const started = await startBuild();
    const next = await answerQuestion(started.build, body, ip);
    return setSession(reply({ view: prospectView(next) }), started.token);
  });
}
