import { availableActions, type AdminAction } from "@/lib/first-win/admin";
import type { Brief } from "@/lib/first-win/brief-schema";
import { DECIDERS, optionLabel, TEAM_SIZES, TIMINGS } from "@/lib/first-win/contact";
import { answerLabel } from "@/lib/first-win/interview";
import type { CheckResult } from "@/lib/first-win/lease";
import { FIT_REASON_TEXT } from "@/lib/first-win/qualify";
import {
  briefOf,
  checksOf,
  contactOf,
  fitReasonsOf,
  turnsOf,
  WITH_FILES,
  type BuildRecord,
} from "@/lib/first-win/record";
import type { RevealState } from "@/lib/first-win/reveal";
import type { FirstWinStatus } from "@/lib/first-win/status";
import { prisma } from "@/lib/prisma";

export type AdminRow = {
  id: string;
  status: FirstWinStatus;
  createdAt: string;
  callAt: string | null;
  /** They booked, but Cal.com hasn't confirmed it. */
  bookingUnverified: boolean;
  contact: { name: string; email: string; company: string; facts: string[] } | null;
  brief: Brief | null;
  answers: { question: string; answer: string }[];
  notFit: string[];
  files: { id: string; name: string; about: string; bytes: number; expiresAt: string }[];
  attempt: number;
  stage: string | null;
  cancelRequested: boolean;
  summary: string | null;
  error: string | null;
  checks: CheckResult[];
  privateUrl: string | null;
  publicUrl: string | null;
  revealState: RevealState;
  actions: AdminAction[];
};

export function adminRow(build: BuildRecord): AdminRow {
  const contact = contactOf(build);
  return {
    id: build.id,
    status: build.status,
    createdAt: build.createdAt.toISOString(),
    callAt: build.callAt?.toISOString() ?? null,
    bookingUnverified: build.status === "files_ready" && build.bookingUid !== null,
    contact: contact
      ? {
          name: contact.name,
          email: contact.email,
          company: contact.company,
          facts: [
            contact.role,
            `Team: ${optionLabel(TEAM_SIZES, contact.teamSize)}`,
            `Who decides: ${optionLabel(DECIDERS, contact.decider)}`,
            `Timing: ${optionLabel(TIMINGS, contact.timing)}`,
          ],
        }
      : null,
    brief: briefOf(build),
    answers: turnsOf(build)
      .filter((turn) => turn.answer !== null)
      .map((turn) => ({
        question: turn.question,
        answer: answerLabel(turn.topic, turn.answer ?? ""),
      })),
    notFit: fitReasonsOf(build).map((reason) => FIT_REASON_TEXT[reason]),
    files: build.files.map(({ id, name, about, bytes, expiresAt }) => ({
      id,
      name,
      about,
      bytes,
      expiresAt: expiresAt.toISOString(),
    })),
    attempt: build.attempt,
    stage: build.stageNote ? `${build.stage}: ${build.stageNote}` : build.stage,
    cancelRequested: build.cancelRequested,
    summary: build.summary,
    error: build.error,
    checks: checksOf(build),
    privateUrl: build.privateUrl,
    publicUrl: build.publicUrl,
    revealState: build.revealState,
    actions: availableActions(build),
  };
}

/** Every request: booked calls first in call order, then the rest, newest first. */
export async function adminRows(): Promise<AdminRow[]> {
  const builds = await prisma.firstWinBuild.findMany({
    include: WITH_FILES,
    orderBy: [{ callAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
  });
  return builds.map(adminRow);
}
