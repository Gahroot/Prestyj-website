import { Prisma, type FirstWinStatus } from "@prisma/client";

import { suggestNextQuestion, writeBrief } from "@/lib/first-win/ai";
import { verifyBooking, type BookingCheck, type BookingProblem } from "@/lib/first-win/booking";
import { fallbackBrief } from "@/lib/first-win/brief";
import type { Brief, BriefEdit } from "@/lib/first-win/brief-schema";
import { freeBuildKey, type Contact } from "@/lib/first-win/contact";
import { sendToCrm } from "@/lib/first-win/crm";
import { FILE_RETENTION_DAYS, MAX_FILES } from "@/lib/first-win/file-rules";
import type { CheckedFile } from "@/lib/first-win/files";
import {
  addNextTurn,
  goBack,
  interviewFinished,
  MAX_AI_CALLS,
  pendingTurn,
  readAnswer,
  recordAnswer,
  startTurns,
  suggestionRoom,
} from "@/lib/first-win/interview";
import { notify } from "@/lib/first-win/notify";
import { fitReasons } from "@/lib/first-win/qualify";
import { LIMITS, withinLimit } from "@/lib/first-win/rate-limit";
import {
  briefOf,
  contactOf,
  headline,
  json,
  turnsOf,
  WITH_FILES,
  type BuildRecord,
} from "@/lib/first-win/record";
import { canTransition } from "@/lib/first-win/status";
import { hashToken, newToken } from "@/lib/first-win/tokens";
import { prisma } from "@/lib/prisma";

/** A refusal the prospect can read. `stale` means the page is behind: show the current step. */
export class Refused extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly stale = false,
  ) {
    super(message);
  }
}

const stale = () => new Refused("This page was out of date. Here's where you left off.", 409, true);

async function reload(id: string): Promise<BuildRecord> {
  return prisma.firstWinBuild.findUniqueOrThrow({ where: { id }, include: WITH_FILES });
}

/** Applies a change only if nothing else changed first. */
async function save(
  build: BuildRecord,
  data: Prisma.FirstWinBuildUpdateManyMutationInput & { status?: FirstWinStatus },
): Promise<BuildRecord> {
  if (data.status && !canTransition(build.status, data.status)) throw stale();
  const { count } = await prisma.firstWinBuild.updateMany({
    where: { id: build.id, version: build.version, status: build.status },
    data: { ...data, version: { increment: 1 } },
  });
  if (count === 0) throw stale();
  return reload(build.id);
}

export async function startBuild(): Promise<{ token: string; build: BuildRecord }> {
  const token = newToken();
  const build = await prisma.firstWinBuild.create({
    data: { tokenHash: hashToken(token), turns: json(startTurns()) },
    include: WITH_FILES,
  });
  return { token, build };
}

export async function findBuild(token: string | undefined): Promise<BuildRecord | null> {
  if (!token || token.length > 200) return null;
  const build = await prisma.firstWinBuild.findUnique({
    where: { tokenHash: hashToken(token) },
    include: WITH_FILES,
  });
  if (!build || build.status !== "interviewing") return build;
  // The page closed while the next question was being written. Carry on with the fixed one.
  const turns = turnsOf(build);
  if (pendingTurn(turns) || interviewFinished(turns)) return build;
  try {
    return await save(build, { turns: json(addNextTurn(turns, null)) });
  } catch (error) {
    if (error instanceof Refused) return reload(build.id);
    throw error;
  }
}

async function mayCallModel(build: BuildRecord, ip: string): Promise<boolean> {
  return (
    Boolean(process.env.ANTHROPIC_API_KEY) &&
    build.aiCalls < MAX_AI_CALLS &&
    (await withinLimit(LIMITS.modelCall, ip))
  );
}

export async function answerQuestion(
  build: BuildRecord,
  input: { answer: string; turn: number },
  ip: string,
): Promise<BuildRecord> {
  const turns = turnsOf(build);
  const current = pendingTurn(turns);
  if (build.status !== "interviewing" || !current || input.turn !== turns.length) throw stale();
  const answer = readAnswer(current, input.answer);
  if (answer === null) throw new Refused("Add a little more, or shorten your answer.", 400);

  const answered = recordAnswer(turns, answer);
  if (interviewFinished(answered)) return save(build, { turns: json(answered) });
  const room = suggestionRoom(answered);
  if ((!room.followUp && !room.reword) || !(await mayCallModel(build, ip))) {
    return save(build, { turns: json(addNextTurn(answered, null)) });
  }
  // Keep the answer before waiting on the model.
  const saved = await save(build, { turns: json(answered), aiCalls: { increment: 1 } });
  const suggestion = await suggestNextQuestion(answered);
  return save(saved, { turns: json(addNextTurn(answered, suggestion)) });
}

export async function stepBack(build: BuildRecord): Promise<BuildRecord> {
  if (build.status === "interviewing") {
    return save(build, { turns: json(goBack(turnsOf(build))) });
  }
  if (build.status === "confirmed") return save(build, { status: "brief_ready" });
  if (build.status === "files_ready" && !build.bookingUid) {
    return save(build, { status: "confirmed" });
  }
  throw stale();
}

export async function saveContact(
  build: BuildRecord,
  contact: Contact,
  attribution: Record<string, string>,
  ip: string,
): Promise<{ build: BuildRecord; newLead: boolean }> {
  const turns = turnsOf(build);
  if (build.status !== "interviewing" || !interviewFinished(turns)) throw stale();
  const newLead = build.contactSavedAt === null;
  const saved = await save(build, {
    contact: json({ ...contact, website: "" }),
    email: contact.email,
    attribution: json(attribution),
    contactSavedAt: build.contactSavedAt ?? new Date(),
  });

  const key = freeBuildKey(contact.email);
  const [used, askModel] = await Promise.all([
    prisma.firstWinBuild.count({ where: { freeBuildKey: key, id: { not: build.id } } }),
    mayCallModel(saved, ip),
  ]);
  const brief =
    (askModel ? await writeBrief(turns, contact) : null) ?? fallbackBrief(turns, contact);
  const reasons = fitReasons(turns, used > 0);
  let done = await save(saved, {
    brief: json(brief),
    fitReasons: json(reasons),
    status: reasons.length === 0 ? "brief_ready" : "not_a_fit",
    ...(askModel ? { aiCalls: { increment: 1 } } : {}),
  });
  if (reasons.length === 0 && !done.crmSentAt) {
    if (await sendToCrm({ contact, brief, turns, attribution })) {
      done = await save(done, { crmSentAt: new Date() });
    }
  }
  return { build: done, newLead };
}

export async function confirmBrief(build: BuildRecord, edit: BriefEdit): Promise<BuildRecord> {
  const brief = briefOf(build);
  if (build.status !== "brief_ready" || !brief) throw stale();
  const next: Brief = {
    ...brief,
    ...edit,
    oneLine: edit.firstWin.title === brief.firstWin.title ? brief.oneLine : edit.firstWin.title,
  };
  return save(build, { brief: json(next), status: "confirmed", confirmedAt: new Date() });
}

export async function saveSoftware(
  build: BuildRecord,
  software: Brief["software"],
): Promise<BuildRecord> {
  const brief = briefOf(build);
  if (build.status !== "confirmed" || !brief) throw stale();
  return save(build, { brief: json({ ...brief, software }) });
}

/** A 4 MB file can take longer to save than the usual 5 seconds. */
const UPLOAD_TIME = { maxWait: 10_000, timeout: 30_000 };

export async function addFile(
  build: BuildRecord,
  file: CheckedFile,
  data: Buffer,
  about: string,
): Promise<BuildRecord> {
  if (build.status !== "confirmed") throw stale();
  await prisma.$transaction(async (tx) => {
    // Lock the request so two uploads at once can't pass the limit.
    const rows = await tx.$queryRaw<{ status: string }[]>`
      SELECT "status"::text FROM "first_win_builds" WHERE "id" = ${build.id} FOR UPDATE`;
    if (rows[0]?.status !== "confirmed") throw stale();
    const existing = await tx.firstWinFile.findMany({
      where: { buildId: build.id },
      select: { sha256: true },
    });
    if (existing.length >= MAX_FILES) {
      throw new Refused(`You can send up to ${MAX_FILES} files. Remove one first.`, 400);
    }
    if (existing.some((item) => item.sha256 === file.sha256)) {
      throw new Refused("You've already added that file.", 400);
    }
    await tx.firstWinFile.create({
      data: {
        ...file,
        about,
        data,
        buildId: build.id,
        expiresAt: new Date(Date.now() + FILE_RETENTION_DAYS * 86_400_000),
      },
    });
    await tx.firstWinBuild.update({
      where: { id: build.id },
      data: { filesConsentAt: build.filesConsentAt ?? new Date(), filesDeletedAt: null },
    });
  }, UPLOAD_TIME);
  return reload(build.id);
}

export async function removeFile(build: BuildRecord, fileId: string): Promise<BuildRecord> {
  if (build.status !== "confirmed") throw stale();
  await prisma.firstWinFile.deleteMany({
    where: { id: fileId, buildId: build.id, build: { status: "confirmed" } },
  });
  return reload(build.id);
}

export async function finishFiles(build: BuildRecord): Promise<BuildRecord> {
  if (build.status !== "confirmed") throw stale();
  if (!briefOf(build)?.software.length)
    throw new Refused("Tell us what you use for this first.", 400);
  // No files is fine: the build then uses sample data, and says so on screen.
  return save(build, { status: "files_ready" });
}

const BOOKING_MESSAGES: Record<BookingProblem, string> = {
  missing_key: "We've got your booking. We're confirming it by hand and will email you.",
  unavailable: "We've got your booking. It's taking a moment to confirm, so check again shortly.",
  not_found: "We can't see that booking yet. Give it a moment, then check again.",
  wrong_event: "That booking is for a different kind of call. We'll email you to sort it out.",
  email_mismatch:
    "That booking uses a different email from the one you gave us. We'll email you to sort it out.",
  not_confirmed:
    "Your booking isn't confirmed yet. Check again once you get the confirmation email.",
  cancelled: "That booking was cancelled. Pick a new time below.",
  past: "That time has passed. Pick a new time below.",
};

/** Puts a verified booking in the build queue. The unique key allows one free build per firm. */
export async function markBooked(
  build: BuildRecord,
  check: Extract<BookingCheck, { ok: true }>,
): Promise<BuildRecord> {
  const contact = contactOf(build);
  if (!contact) throw stale();
  try {
    const booked = await save(build, {
      status: "booked",
      bookingUid: check.uid,
      bookingVerifiedAt: new Date(),
      callAt: check.callAt,
      freeBuildKey: freeBuildKey(contact.email),
    });
    await notify({
      kind: "booked",
      ...headline(booked),
      callAt: check.callAt,
      filesExpireAt: booked.files[0]?.expiresAt ?? null,
    });
    return booked;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return save(build, { status: "not_a_fit", fitReasons: json(["already_used"]) });
    }
    throw error;
  }
}

export async function reportBooking(
  build: BuildRecord,
  uid: string | null,
): Promise<{ build: BuildRecord; newlyBooked: boolean; message: string | null }> {
  if (build.status === "booked" || build.status === "building") {
    return { build, newlyBooked: false, message: null };
  }
  const bookingUid = uid ?? build.bookingUid;
  const contact = contactOf(build);
  if (build.status !== "files_ready" || !contact || !bookingUid) throw stale();

  const isNew = bookingUid !== build.bookingUid;
  const saved = isNew ? await save(build, { bookingUid }) : build;
  const check = await verifyBooking(bookingUid, contact.email);
  if (check.ok) {
    const booked = await markBooked(saved, check);
    return { build: booked, newlyBooked: booked.status === "booked", message: null };
  }
  if (isNew) await notify({ kind: "unverified", ...headline(saved), reason: check.reason });
  const gone = check.reason === "cancelled" || check.reason === "past";
  return {
    build: gone ? await save(saved, { bookingUid: null }) : saved,
    newlyBooked: false,
    message: BOOKING_MESSAGES[check.reason],
  };
}
