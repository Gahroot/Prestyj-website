import type { Brief } from "@/lib/first-win/brief-schema";
import {
  interviewFinished,
  pendingTurn,
  questionTotal,
  startTurns,
  topicById,
  type Option,
  type Turn,
} from "@/lib/first-win/interview";
import { FIT_REASON_TEXT } from "@/lib/first-win/qualify";
import {
  briefOf,
  contactOf,
  fitReasonsOf,
  turnsOf,
  type BuildRecord,
} from "@/lib/first-win/record";
import type { FirstWinStatus } from "@/lib/first-win/status";

export type Step =
  | "interview"
  | "contact"
  | "brief"
  | "files"
  | "booking"
  | "done"
  | "not_a_fit"
  | "expired";

export type ProspectView = {
  step: Step;
  /** Sent back with each answer so a double click can't answer the next question too. */
  turn: number;
  question: {
    title: string;
    help: string;
    options: readonly Option[] | null;
    draft: string;
    number: number;
    total: number;
    /** Greyed out in the empty answer box. */
    example: string;
  } | null;
  contact: { name: string; email: string } | null;
  brief: Omit<Brief, "company"> | null;
  files: { id: string; name: string; about: string; bytes: number }[];
  notFit: string[];
  booking: { callAt: string | null; beingChecked: boolean; building: boolean } | null;
};

const STEPS: Record<FirstWinStatus, Step> = {
  interviewing: "interview",
  brief_ready: "brief",
  confirmed: "files",
  files_ready: "booking",
  booked: "done",
  building: "done",
  ready: "done",
  revealed: "done",
  failed: "done",
  not_a_fit: "not_a_fit",
  expired: "expired",
};

export function questionView(turns: readonly Turn[]) {
  const turn = pendingTurn(turns);
  if (!turn) return null;
  return {
    title: turn.question,
    help: turn.help,
    options: topicById(turn.topic).options ?? null,
    draft: turn.draft ?? "",
    number: turns.length,
    total: questionTotal(turns),
    example: turn.example ?? (turn.followUp ? "" : (topicById(turn.topic).example ?? "")),
  };
}

/** What someone sees before they've answered anything. */
export function freshView(): ProspectView {
  return {
    step: "interview",
    turn: 1,
    question: questionView(startTurns()),
    contact: null,
    brief: null,
    files: [],
    notFit: [],
    booking: null,
  };
}

/**
 * Everything a prospect may see, and nothing else. Build progress, results and links are
 * deliberately absent: they see the build for the first time on the call.
 */
export function prospectView(build: BuildRecord): ProspectView {
  const turns = turnsOf(build);
  const contact = contactOf(build);
  const brief = briefOf(build);
  let step = STEPS[build.status];
  if (step === "interview" && interviewFinished(turns)) step = "contact";
  const showBrief =
    brief !== null && step !== "interview" && step !== "contact" && step !== "expired";
  return {
    step,
    turn: turns.length,
    question: step === "interview" ? questionView(turns) : null,
    contact: contact ? { name: contact.name, email: contact.email } : null,
    brief: showBrief
      ? {
          oneLine: brief.oneLine,
          firstWin: brief.firstWin,
          passChecks: brief.passChecks,
          software: brief.software,
          laterWins: brief.laterWins,
        }
      : null,
    files: build.files.map(({ id, name, about, bytes }) => ({ id, name, about, bytes })),
    notFit: fitReasonsOf(build).map((reason) => FIT_REASON_TEXT[reason]),
    booking:
      step === "booking" || step === "done"
        ? {
            callAt: step === "done" ? (build.callAt?.toISOString() ?? null) : null,
            beingChecked: step === "booking" && build.bookingUid !== null,
            building: step === "done" && build.status !== "failed",
          }
        : null,
  };
}
