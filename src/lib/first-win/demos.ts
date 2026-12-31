import { z } from "zod";

import type { Brief } from "@/lib/first-win/brief-schema";
import { notify } from "@/lib/first-win/notify";
import { briefOf, checksOf, contactOf, headline, WITH_FILES } from "@/lib/first-win/record";
import type { FirstWinStatus } from "@/lib/first-win/status";
import { prisma } from "@/lib/prisma";

/** Every client demo in one list, for `npm run demos` and the agents that use it. */

/** The build machine reports each running demo about every 30 seconds. */
const FRESH_MS = 3 * 60_000;
const ALERT_BEFORE_CALL_MS = 3 * 3_600_000;

export const aliveSchema = z.object({
  runnerId: z.string().trim().min(1).max(100),
  demos: z
    .array(z.object({ buildId: z.string().min(1).max(100), ok: z.boolean(), warm: z.boolean() }))
    .max(200),
});

type Facts = {
  status: FirstWinStatus;
  revealState: string;
  checks: { pass: boolean }[];
  aliveAt: Date | null;
  linkWarm: boolean;
};

/** Can this be shown on a call right now? Says yes only on fresh proof, never on an old result. */
export function readiness(facts: Facts, now = new Date()): { ready: boolean; why: string } {
  const no = (why: string) => ({ ready: false, why });
  switch (facts.status) {
    case "booked":
      return no("Waiting to be built.");
    case "building":
      return no("Being built now.");
    case "failed":
      return no("The build failed.");
    case "ready":
    case "revealed":
      break;
    default:
      return no("No build yet.");
  }
  if (facts.revealState === "close_requested" || facts.revealState === "closed") {
    return no("Closed and removed.");
  }
  const passed = facts.checks.filter((check) => check.pass).length;
  if (passed === 0 || passed < facts.checks.length) {
    return no(`Only ${passed} of ${facts.checks.length} checks passed.`);
  }
  const age = facts.aliveAt ? now.getTime() - facts.aliveAt.getTime() : Infinity;
  if (age > FRESH_MS) {
    return no("It was built, but it isn't answering right now. Check the build machine.");
  }
  const link = facts.linkWarm
    ? "The client link is ready."
    : "The client link isn't working yet, so share your screen.";
  return {
    ready: true,
    why: `${passed} of ${passed} checks passed. It answered ${Math.max(0, Math.round(age / 1000))} seconds ago. ${link}`,
  };
}

export type Demo = {
  id: string;
  company: string;
  title: string;
  contact: string;
  status: FirstWinStatus;
  ready: boolean;
  why: string;
  callAt: string | null;
  usesSampleData: boolean;
  openUrl: string | null;
  clientUrl: string | null;
  stage: string | null;
  error: string | null;
  brief: Brief | null;
  checks: { check: string; pass: boolean; evidence: string }[];
  changes: {
    text: string;
    status: string;
    stage: string | null;
    result: string | null;
    askedAt: string;
  }[];
};

export async function listDemos(now = new Date()): Promise<Demo[]> {
  const builds = await prisma.firstWinBuild.findMany({
    where: { status: { in: ["booked", "building", "ready", "revealed", "failed"] } },
    include: { ...WITH_FILES, changes: { orderBy: { createdAt: "asc" } } },
    orderBy: [{ callAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
  });
  return builds
    .filter((build) => build.revealState !== "closed")
    .map((build) => {
      const contact = contactOf(build);
      const checks = checksOf(build);
      return {
        id: build.id,
        ...headline(build),
        contact: contact ? `${contact.name}, ${contact.email}` : "",
        status: build.status,
        ...readiness({ ...build, checks }, now),
        callAt: build.callAt?.toISOString() ?? null,
        usesSampleData: build.files.length === 0,
        openUrl: build.privateUrl,
        clientUrl: build.publicUrl,
        stage: build.stage,
        error: build.error,
        brief: briefOf(build),
        checks,
        changes: build.changes.map((change) => ({
          text: change.text,
          status: change.status,
          stage: change.stage,
          result: change.result,
          askedAt: change.createdAt.toISOString(),
        })),
      };
    });
}

/** Saves what the build machine just saw, then warns Nolan about any call that isn't covered. */
export async function saveAlive(
  { runnerId, demos }: z.infer<typeof aliveSchema>,
  now = new Date(),
): Promise<void> {
  for (const { buildId, ok, warm } of demos) {
    await prisma.firstWinBuild.updateMany({
      where: { id: buildId, runnerId },
      data: { linkWarm: warm, ...(ok ? { aliveAt: now } : {}) },
    });
  }
  await warnAboutCalls(now);
}

export async function warnAboutCalls(now = new Date()): Promise<void> {
  const soon = await prisma.firstWinBuild.findMany({
    where: {
      callAt: { gt: now, lte: new Date(now.getTime() + ALERT_BEFORE_CALL_MS) },
      status: { in: ["booked", "building", "ready", "revealed", "failed"] },
      alertedAt: null,
    },
    include: WITH_FILES,
  });
  for (const build of soon) {
    const { ready, why } = readiness({ ...build, checks: checksOf(build) }, now);
    if (ready) continue;
    const { count } = await prisma.firstWinBuild.updateMany({
      where: { id: build.id, alertedAt: null },
      data: { alertedAt: now },
    });
    if (count > 0) {
      await notify({ kind: "not_ready", ...headline(build), callAt: build.callAt, reason: why });
    }
  }
}
