import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";

import { findBuild, Refused } from "@/lib/first-win/prospect";
import { clientIp, withinLimit, type Limit } from "@/lib/first-win/rate-limit";
import type { BuildRecord } from "@/lib/first-win/record";
import { hasBearer } from "@/lib/first-win/tokens";
import { freshView, prospectView } from "@/lib/first-win/view";

export const SESSION_COOKIE = "pj_first_win";
const COOKIE_PATH = "/api/first-win";
const NO_STORE = { "Cache-Control": "no-store" } as const;
const MAX_JSON_BYTES = 64 * 1024;

export function reply(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** Reads and checks a JSON body. Null when it isn't valid. */
export async function readBody<T>(
  request: Request,
  schema: z.ZodType<T>,
  maxBytes = MAX_JSON_BYTES,
): Promise<T | null> {
  try {
    const text = await request.text();
    if (text.length > maxBytes) return null;
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function sessionToken(request: NextRequest): string | undefined {
  return request.cookies.get(SESSION_COOKIE)?.value;
}

export function setSession(response: NextResponse, token: string): NextResponse {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: COOKIE_PATH,
    maxAge: 60 * 60 * 24 * 45,
  });
  return response;
}

export function clearSession(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: COOKIE_PATH, maxAge: 0 });
  return response;
}

/** Browsers say where a request came from. Refuse changes sent from another site. */
function fromAnotherSite(request: Request): boolean {
  return request.headers.get("sec-fetch-site") === "cross-site";
}

/**
 * Runs a prospect's change against their own request, found only through the session cookie.
 * No id is ever accepted from the page, so nobody can reach someone else's request.
 */
export async function prospectChange(
  request: NextRequest,
  limit: Limit,
  change: (build: BuildRecord | null, ip: string) => Promise<NextResponse>,
): Promise<NextResponse> {
  if (fromAnotherSite(request)) return reply({ error: "Not allowed" }, 403);
  let build: BuildRecord | null = null;
  try {
    const ip = clientIp(request);
    if (!(await withinLimit(limit, ip))) {
      return reply({ error: "Too many tries. Wait a little, then try again." }, 429);
    }
    build = await findBuild(sessionToken(request));
    return await change(build, ip);
  } catch (error) {
    if (error instanceof Refused) {
      const current = error.stale ? await findBuild(sessionToken(request)) : build;
      return reply(
        { error: error.message, view: current ? prospectView(current) : freshView() },
        error.status,
      );
    }
    // Prisma messages can quote values, so only the kind of error is logged.
    console.error("[first-win] request failed:", error instanceof Error ? error.name : "unknown");
    return reply({ error: "Something went wrong on our side. Try again in a minute." }, 500);
  }
}

export const noSession = () =>
  reply({ error: "This request has ended. Start again.", view: freshView() }, 409);

/** Guards every runner route. */
export async function runnerRoute(
  request: Request,
  handle: () => Promise<NextResponse>,
): Promise<NextResponse> {
  if (!hasBearer(request, process.env.FIRST_WIN_RUNNER_TOKEN)) {
    return reply({ error: "Unauthorized" }, 401);
  }
  try {
    return await handle();
  } catch (error) {
    console.error(
      "[first-win] runner request failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return reply({ error: "Server error" }, 500);
  }
}

/** Guards the routes behind `npm run demos` and `npm run business`: the admin password as a token. */
export async function ownerRoute(
  request: Request,
  handle: () => Promise<NextResponse>,
): Promise<NextResponse> {
  if (!hasBearer(request, process.env.ADMIN_SECRET)) return reply({ error: "Unauthorized" }, 401);
  try {
    return await handle();
  } catch (error) {
    console.error(
      "[first-win] owner request failed:",
      error instanceof Error ? error.name : "unknown",
    );
    return reply({ error: "Server error" }, 500);
  }
}

export const leaseToken = (request: Request) => request.headers.get("x-lease-token") ?? "";
export const leaseLost = () => reply({ error: "Lease lost" }, 409);
export const badInput = () => reply({ error: "Invalid input" }, 400);

/** File contents leave the database only through this, and only on runner routes. */
export function fileReply(file: { data: Uint8Array; mime: string; bytes: number }): NextResponse {
  return new NextResponse(new Uint8Array(file.data), {
    headers: {
      ...NO_STORE,
      "Content-Type": file.mime,
      "Content-Length": String(file.bytes),
      "Content-Disposition": "attachment",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
