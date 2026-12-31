import { verifyBooking, type BookingCheck } from "@/lib/first-win/booking";
import { goalSentence, prdMarkdown } from "@/lib/first-win/brief";
import {
  afterExpiredLease,
  buildsEnabled,
  leaseExpiry,
  maxBuildsPerDay,
  unprovenChecks,
  type Completion,
} from "@/lib/first-win/lease";
import { notify } from "@/lib/first-win/notify";
import { markBooked, Refused } from "@/lib/first-win/prospect";
import {
  briefOf,
  contactOf,
  FILE_FIELDS,
  headline,
  json,
  WITH_FILES,
  type BuildRecord,
} from "@/lib/first-win/record";
import { afterPublicUrl } from "@/lib/first-win/reveal";
import { statusesBefore } from "@/lib/first-win/status";
import { hashToken, newToken } from "@/lib/first-win/tokens";
import { prisma } from "@/lib/prisma";

type Verify = (uid: string, email: string, now: Date) => Promise<BookingCheck>;

/** One claim at a time across every server, so the daily cap can't be passed by a race. */
const CLAIM_LOCK = 720_190_331;
const MAX_CANDIDATES = 10;
const RECHECK_AFTER_MS = 5 * 60_000;

const NO_LEASE = { leaseTokenHash: null, leaseExpiresAt: null } as const;

export type ClaimedBuild = {
  buildId: string;
  leaseToken: string;
  callAt: string;
  attempt: number;
  goal: string;
  prd: string;
  passChecks: string[];
  files: { id: string; name: string; mime: string; bytes: number; sha256: string }[];
};

/** Requeues or fails every build whose runner went quiet. */
export async function sweepExpiredLeases(now = new Date()): Promise<void> {
  const quiet = await prisma.firstWinBuild.findMany({
    where: { status: "building", leaseExpiresAt: { lte: now } },
    include: WITH_FILES,
  });
  for (const build of quiet) {
    const next = afterExpiredLease(build);
    const error = build.cancelRequested
      ? "Cancelled."
      : "The build machine stopped answering twice.";
    const { count } = await prisma.firstWinBuild.updateMany({
      where: {
        id: build.id,
        status: "building",
        leaseTokenHash: build.leaseTokenHash,
        leaseExpiresAt: { lte: now },
      },
      data:
        next === "booked"
          ? { ...NO_LEASE, status: "booked", stage: null, stageNote: null }
          : { ...NO_LEASE, status: "failed", error, completedAt: now },
    });
    if (count > 0 && next === "failed" && !build.cancelRequested) {
      await notify({ kind: "failed", ...headline(build), callAt: build.callAt, error });
    }
  }
}

/** Bookings reported while Cal.com was unreachable, or before the key was set. */
async function recheckReportedBookings(now: Date, verify: Verify): Promise<void> {
  if (!process.env.CAL_API_KEY) return;
  const waiting = await prisma.firstWinBuild.findMany({
    where: {
      status: "files_ready",
      bookingUid: { not: null },
      updatedAt: { lte: new Date(now.getTime() - RECHECK_AFTER_MS) },
    },
    orderBy: { updatedAt: "asc" },
    take: 3,
    include: WITH_FILES,
  });
  for (const build of waiting) {
    const contact = contactOf(build);
    if (!contact || !build.bookingUid) continue;
    const check = await verify(build.bookingUid, contact.email, now);
    try {
      if (check.ok) await markBooked(build, check);
      // Touch the row so the next check waits its turn.
      else await prisma.firstWinBuild.update({ where: { id: build.id }, data: { stage: null } });
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
    }
  }
}

/** Builds first claimed today. A second attempt at one of them doesn't count again. */
async function capReached(
  now: Date,
  db: Pick<typeof prisma, "firstWinBuild"> = prisma,
): Promise<boolean> {
  const day = new Date(now);
  day.setUTCHours(0, 0, 0, 0);
  const today = await db.firstWinBuild.count({ where: { firstClaimedAt: { gte: day } } });
  return today >= maxBuildsPerDay();
}

/**
 * Looks at the earliest booked call again in Cal.com. True when it's safe to build now.
 * "reorder" means the call moved, so the queue must be looked at again.
 */
async function recheckCandidate(
  build: BuildRecord,
  now: Date,
  verify: Verify,
): Promise<"build" | "skip" | "reorder"> {
  const contact = contactOf(build);
  const guard = { id: build.id, status: "booked", version: build.version } as const;
  const fail = async (error: string) => {
    const { count } = await prisma.firstWinBuild.updateMany({
      where: guard,
      data: { status: "failed", error, completedAt: now },
    });
    if (count > 0)
      await notify({ kind: "failed", ...headline(build), callAt: build.callAt, error });
    return "skip" as const;
  };
  if (!contact || !build.bookingUid || !briefOf(build)) return fail("The request is incomplete.");
  if (build.files.some((file) => file.expiresAt <= now)) return fail("The files were deleted.");

  const check = await verify(build.bookingUid, contact.email, now);
  if (check.ok) {
    if (check.uid === build.bookingUid && check.callAt.getTime() === build.callAt?.getTime()) {
      return "build";
    }
    await prisma.firstWinBuild.updateMany({
      where: guard,
      data: { bookingUid: check.uid, callAt: check.callAt, version: { increment: 1 } },
    });
    return "reorder";
  }
  switch (check.reason) {
    case "missing_key":
    case "unavailable":
    case "not_confirmed":
      return "skip";
    case "past":
      return fail("The call time passed before it was built.");
    default: {
      const { count } = await prisma.firstWinBuild.updateMany({
        where: guard,
        data: {
          status: "files_ready",
          bookingUid: null,
          bookingVerifiedAt: null,
          callAt: null,
          version: { increment: 1 },
        },
      });
      if (count > 0) await notify({ kind: "call_lost", ...headline(build), reason: check.reason });
      return "skip";
    }
  }
}

const FIRST_LEASE_MS = 2 * 60_000;
/** Room for a busy database. */
const CLAIM_TIME = { maxWait: 10_000, timeout: 20_000 };

/** Takes the row only if no other runner has it. */
async function takeLease(
  id: string,
  runnerId: string,
  now: Date,
): Promise<{ build: BuildRecord; leaseToken: string } | null> {
  const leaseToken = newToken();
  const build = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(${CLAIM_LOCK})::text`;
    const rows = await tx.$queryRaw<{ firstClaimedAt: Date | null }[]>`
      SELECT "first_claimed_at" AS "firstClaimedAt" FROM "first_win_builds"
      WHERE "id" = ${id} AND "status" = 'booked' AND "booking_verified_at" IS NOT NULL
      FOR UPDATE SKIP LOCKED`;
    const row = rows[0];
    if (!row) return null;
    if (!row.firstClaimedAt && (await capReached(now, tx))) return null;
    return tx.firstWinBuild.update({
      where: { id },
      data: {
        status: "building",
        version: { increment: 1 },
        attempt: { increment: 1 },
        firstClaimedAt: row.firstClaimedAt ?? now,
        runnerId,
        leaseTokenHash: hashToken(leaseToken),
        // Short, because the runner checks in at once. If this reply gets lost, it is soon free again.
        leaseExpiresAt: new Date(now.getTime() + FIRST_LEASE_MS),
        heartbeatAt: now,
        cancelRequested: false,
        stage: "claimed",
        stageNote: null,
        error: null,
      },
      include: WITH_FILES,
    });
  }, CLAIM_TIME);
  return build ? { build, leaseToken } : null;
}

export async function claimNextBuild(
  runnerId: string,
  { now = new Date(), verify = verifyBooking as Verify } = {},
): Promise<ClaimedBuild | null> {
  if (!buildsEnabled()) return null;
  await sweepExpiredLeases(now);
  await recheckReportedBookings(now, verify);

  const skipped: string[] = [];
  for (let look = 0; look < MAX_CANDIDATES; look++) {
    const capped = await capReached(now);
    const next = await prisma.firstWinBuild.findFirst({
      where: {
        status: "booked",
        id: { notIn: skipped },
        ...(capped ? { firstClaimedAt: { not: null } } : {}),
      },
      orderBy: [{ callAt: "asc" }, { createdAt: "asc" }],
      include: WITH_FILES,
    });
    if (!next) return null;
    const verdict = await recheckCandidate(next, now, verify);
    if (verdict === "reorder") continue;
    const claim = verdict === "build" ? await takeLease(next.id, runnerId, now) : null;
    if (!claim) {
      skipped.push(next.id);
      continue;
    }
    const { build, leaseToken } = claim;
    const brief = briefOf(build);
    if (!brief || !build.callAt) throw new Error("Claimed a build without a brief or call time");
    return {
      buildId: build.id,
      leaseToken,
      callAt: build.callAt.toISOString(),
      attempt: build.attempt,
      goal: goalSentence(brief, build.files.length > 0),
      prd: prdMarkdown(brief, build.files),
      passChecks: brief.passChecks,
      files: build.files.map(({ id, name, mime, bytes, sha256 }) => ({
        id,
        name,
        mime,
        bytes,
        sha256,
      })),
    };
  }
  return null;
}

const liveLease = (buildId: string, leaseToken: string, now: Date) => ({
  id: buildId,
  status: "building" as const,
  leaseTokenHash: hashToken(leaseToken),
  leaseExpiresAt: { gt: now },
});

export async function heartbeat(
  buildId: string,
  leaseToken: string,
  input: { stage: string; note?: string | undefined },
  now = new Date(),
): Promise<{ cancel: boolean } | null> {
  const { count } = await prisma.firstWinBuild.updateMany({
    where: liveLease(buildId, leaseToken, now),
    data: {
      leaseExpiresAt: leaseExpiry(now),
      heartbeatAt: now,
      stage: input.stage,
      stageNote: input.note ?? null,
    },
  });
  if (count === 0) return null;
  const build = await prisma.firstWinBuild.findUnique({
    where: { id: buildId },
    select: { cancelRequested: true },
  });
  return { cancel: build?.cancelRequested ?? true };
}

/** "lease" when this runner no longer holds the build. Null when the file isn't part of it. */
export async function readFile(
  buildId: string,
  fileId: string,
  leaseToken: string,
  now = new Date(),
) {
  const held = await prisma.firstWinBuild.count({ where: liveLease(buildId, leaseToken, now) });
  if (held === 0) return "lease" as const;
  return prisma.firstWinFile.findFirst({
    where: { id: fileId, buildId, expiresAt: { gt: now } },
    select: { ...FILE_FIELDS, data: true },
  });
}

export type CompleteResult =
  | { ok: true; status: "ready" | "failed" }
  | { ok: false; reason: "lease" }
  | { ok: false; reason: "unproven"; checks: string[] };

export async function completeBuild(
  buildId: string,
  leaseToken: string,
  input: Completion,
  now = new Date(),
): Promise<CompleteResult> {
  const build = await prisma.firstWinBuild.findFirst({
    where: { id: buildId, leaseTokenHash: hashToken(leaseToken) },
    include: WITH_FILES,
  });
  if (!build) return { ok: false, reason: "lease" };
  // The same report sent twice. The token is kept after finishing so this can be recognised.
  if (build.status !== "building") {
    return { ok: true, status: build.status === "failed" ? "failed" : "ready" };
  }

  const cancelled = build.cancelRequested;
  if (input.status === "ready" && !cancelled) {
    const unproven = unprovenChecks(briefOf(build)?.passChecks ?? [], input.checks);
    if (unproven.length > 0 || !briefOf(build)?.passChecks.length) {
      return { ok: false, reason: "unproven", checks: unproven };
    }
  }
  const status = cancelled ? "failed" : input.status;
  const error = cancelled ? "Cancelled." : (input.error ?? (input.summary || "No reason given."));
  const { count } = await prisma.firstWinBuild.updateMany({
    where: { id: buildId, status: "building", leaseTokenHash: build.leaseTokenHash },
    data: {
      status,
      leaseExpiresAt: null,
      completedAt: now,
      stage: null,
      stageNote: null,
      summary: input.summary,
      checks: json(input.checks),
      privateUrl: status === "ready" ? (input.privateUrl ?? null) : null,
      error: status === "failed" ? error : null,
      // Cancelled after it was built: the runner is hosting a copy, so ask for it to be removed.
      revealState: cancelled && input.status === "ready" ? "close_requested" : "none",
      publicUrl: null,
    },
  });
  if (count === 0) return completeBuild(buildId, leaseToken, input, now);
  if (status === "ready") {
    await notify({ kind: "ready", ...headline(build), callAt: build.callAt });
  } else if (!cancelled) {
    await notify({ kind: "failed", ...headline(build), callAt: build.callAt, error });
  }
  return { ok: true, status };
}

export async function revealRequests(runnerId: string): Promise<{
  open: { buildId: string }[];
  close: { buildId: string }[];
}> {
  const rows = await prisma.firstWinBuild.findMany({
    where: { runnerId, revealState: { in: ["open_requested", "close_requested"] } },
    select: { id: true, revealState: true },
    orderBy: { callAt: "asc" },
  });
  const pick = (state: string) =>
    rows.filter((row) => row.revealState === state).map((row) => ({ buildId: row.id }));
  return { open: pick("open_requested"), close: pick("close_requested") };
}

/** The runner reports the public link, or null once its copy is gone. */
export async function setPublicUrl(
  buildId: string,
  url: string | null,
  now = new Date(),
): Promise<"ok" | "not_found" | "refused"> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const build = await prisma.firstWinBuild.findUnique({ where: { id: buildId } });
    if (!build) return "not_found";
    const next = afterPublicUrl(build.status, build.revealState, url);
    if (!next) return "refused";
    const revealed = next.status === "revealed" && build.status !== "revealed";
    if (revealed && !statusesBefore("revealed").includes(build.status)) return "refused";
    const { count } = await prisma.firstWinBuild.updateMany({
      where: { id: buildId, status: build.status, revealState: build.revealState },
      data: {
        ...next,
        ...(revealed ? { revealedAt: now } : {}),
        ...(url === null ? { privateUrl: null } : {}),
      },
    });
    if (count > 0) return "ok";
  }
  return "refused";
}
