import { z } from "zod";

import { goalSentence, prdMarkdown } from "@/lib/first-win/brief";
import { checkResultSchema } from "@/lib/first-win/lease";
import { notify } from "@/lib/first-win/notify";
import { briefOf, FILE_FIELDS, headline, json, WITH_FILES } from "@/lib/first-win/record";
import { cleanAnswer } from "@/lib/first-win/text";
import { prisma } from "@/lib/prisma";

/**
 * Changes Nolan asks for on one client's demo. Each belongs to exactly one build. The runner that
 * hosts the demo makes the change in a separate copy, tests it, and only then swaps it in.
 */
export const MAX_CHANGE_LENGTH = 1500;
const MAX_ATTEMPTS = 2;
const EARLIER_RETESTED = 8;

export const changeTextSchema = z
  .string()
  .transform(cleanAnswer)
  .pipe(z.string().min(4).max(MAX_CHANGE_LENGTH));

const id = z.string().min(1).max(100);
export const claimChangeSchema = z.object({
  runnerId: z.string().trim().min(1).max(100),
  /** Changes this runner is still working on. Any other it once took was lost, so it runs again. */
  holding: z.array(id).max(50),
});
export const changeReportSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("working"), stage: z.string().trim().min(1).max(100) }),
  z.object({
    status: z.literal("done"),
    result: z.string().max(4000),
    checks: z.array(checkResultSchema).min(1).max(40),
  }),
  z.object({ status: z.literal("failed"), result: z.string().max(4000) }),
]);
export type ChangeReport = z.infer<typeof changeReportSchema>;

/** A demo that is up and not being taken down. */
const LIVE = {
  status: { in: ["ready", "revealed"] },
  revealState: { in: ["none", "open_requested", "open"] },
} as const satisfies object;

/** Accepted while it is still being built too: it then waits for the first version. */
const CHANGEABLE = {
  status: { in: ["booked", "building", "ready", "revealed"] },
  revealState: LIVE.revealState,
  cancelRequested: false,
} as const satisfies object;

export async function requestChange(buildId: string, text: string): Promise<"ok" | "refused"> {
  const open = await prisma.firstWinBuild.count({ where: { ...mutable(CHANGEABLE), id: buildId } });
  if (open === 0) return "refused";
  await prisma.firstWinChange.create({ data: { buildId, text } });
  return "ok";
}

export type ClaimedChange = {
  changeId: string;
  buildId: string;
  text: string;
  /** Changes already in the demo, oldest first. They are tested again with this one. */
  earlier: string[];
  goal: string;
  prd: string;
  passChecks: string[];
  files: { id: string; name: string; mime: string; bytes: number; sha256: string }[];
};

/** The oldest waiting change on a demo this runner hosts. One at a time per demo. */
export async function claimChange(
  { runnerId, holding }: z.infer<typeof claimChangeSchema>,
  now = new Date(),
): Promise<ClaimedChange | null> {
  const lost = { status: "working", id: { notIn: holding }, build: { runnerId } } as const;
  await prisma.firstWinChange.updateMany({
    where: { ...lost, attempt: { gte: MAX_ATTEMPTS } },
    data: { status: "failed", result: "The build machine stopped twice.", finishedAt: now },
  });
  await prisma.firstWinChange.updateMany({ where: lost, data: { status: "queued", stage: null } });
  await prisma.firstWinChange.updateMany({
    where: {
      status: "queued",
      build: {
        OR: [
          { status: { in: ["expired", "failed"] } },
          { revealState: { in: ["close_requested", "closed"] } },
        ],
      },
    },
    data: { status: "failed", result: "The demo was removed first.", finishedAt: now },
  });

  const next = await prisma.firstWinChange.findFirst({
    where: {
      status: "queued",
      build: { ...mutable(LIVE), runnerId, changes: { none: { status: "working" } } },
    },
    orderBy: { createdAt: "asc" },
    include: { build: { include: WITH_FILES } },
  });
  const brief = next && briefOf(next.build);
  if (!next || !brief) return null;
  const { count } = await prisma.firstWinChange.updateMany({
    where: { id: next.id, status: "queued" },
    data: { status: "working", attempt: { increment: 1 }, startedAt: now, stage: "claimed" },
  });
  if (count === 0) return null;
  const { build } = next;
  const earlier = await prisma.firstWinChange.findMany({
    where: { buildId: build.id, status: "done" },
    orderBy: { finishedAt: "desc" },
    take: EARLIER_RETESTED,
    select: { text: true },
  });
  return {
    changeId: next.id,
    buildId: build.id,
    text: next.text,
    earlier: earlier.map((change) => change.text).reverse(),
    goal: goalSentence(brief, build.files.length > 0),
    prd: prdMarkdown(brief, build.files),
    passChecks: brief.passChecks,
    files: build.files.map(({ id: fileId, name, mime, bytes, sha256 }) => ({
      id: fileId,
      name,
      mime,
      bytes,
      sha256,
    })),
  };
}

/** Saves progress or the outcome. "lost" when the change or its demo is no longer active. */
export async function reportChange(
  changeId: string,
  report: ChangeReport,
  now = new Date(),
): Promise<"ok" | "lost" | "unproven"> {
  if (report.status === "done" && report.checks.some((check) => !check.pass)) return "unproven";
  const change = await prisma.firstWinChange.findUnique({
    where: { id: changeId },
    include: { build: { include: WITH_FILES } },
  });
  if (!change) return "lost";
  // The same outcome sent twice.
  if (change.status === report.status && report.status !== "working") return "ok";
  const where = { id: changeId, status: "working" as const, build: mutable(LIVE) };
  if (report.status === "working") {
    const { count } = await prisma.firstWinChange.updateMany({
      where,
      data: { stage: report.stage },
    });
    return count > 0 ? "ok" : "lost";
  }
  const { count } = await prisma.firstWinChange.updateMany({
    where,
    data: { status: report.status, result: report.result, stage: null, finishedAt: now },
  });
  if (count === 0) return "lost";
  if (report.status === "done") {
    await prisma.firstWinBuild.update({
      where: { id: change.buildId },
      data: { checks: json(report.checks) },
    });
  }
  await notify({
    kind: report.status === "done" ? "changed" : "change_failed",
    ...headline(change.build),
    change: change.text,
    result: report.result,
  });
  return "ok";
}

/** A file for a change in progress. Null when it isn't part of that client's request. */
export async function readChangeFile(changeId: string, fileId: string, now = new Date()) {
  return prisma.firstWinFile.findFirst({
    where: {
      id: fileId,
      expiresAt: { gt: now },
      build: { changes: { some: { id: changeId, status: "working" } } },
    },
    select: { ...FILE_FIELDS, data: true },
  });
}

/** Prisma wants arrays it may change; the constants above are read-only. */
function mutable<
  T extends { status: { in: readonly unknown[] }; revealState: { in: readonly unknown[] } },
>(filter: T) {
  return {
    ...filter,
    status: { in: [...filter.status.in] as T["status"]["in"][number][] },
    revealState: { in: [...filter.revealState.in] as T["revealState"]["in"][number][] },
  };
}
