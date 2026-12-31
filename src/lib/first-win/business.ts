import { z } from "zod";

import { ATTRIBUTION_KEYS } from "@/lib/attribution/keys";
import { TEAM_SIZES, optionLabel } from "@/lib/first-win/contact";
import { answerLabel, answersFor } from "@/lib/first-win/interview";
import { listParts } from "@/lib/first-win/library";
import { briefOf, contactOf, json, turnsOf } from "@/lib/first-win/record";
import { cleanAnswer } from "@/lib/first-win/text";
import { prisma } from "@/lib/prisma";

/** What the interviews, calls and money say. Used by `npm run business`. */

const DAY_MS = 86_400_000;
export const OUTCOMES = ["no_show", "showed", "won", "lost"] as const;
export const ENTRY_KINDS = ["ad_spend", "collected", "other_cost", "owner_hours"] as const;
const id = z.string().min(1).max(100);
const note = z.string().transform(cleanAnswer).pipe(z.string().max(4000));

export const businessSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("outcome"), id, outcome: z.enum(OUTCOMES), note: note.optional() }),
  z.object({ action: z.literal("note"), id, note: note.pipe(z.string().min(3)) }),
  z.object({
    action: z.literal("entry"),
    kind: z.enum(ENTRY_KINDS),
    amount: z.number().finite().min(-1_000_000).max(1_000_000),
    note: note.optional(),
    id: id.optional(),
    on: z.coerce.date().optional(),
  }),
  z.object({ action: z.literal("part"), id, status: z.enum(["approved", "rejected"]) }),
]);

type CallNote = { at: string; text: string };

export async function saveCall(
  buildId: string,
  change: { outcome?: (typeof OUTCOMES)[number] | undefined; note?: string | undefined },
  now = new Date(),
): Promise<boolean> {
  const build = await prisma.firstWinBuild.findUnique({ where: { id: buildId } });
  if (!build) return false;
  const notes = build.callNotes as unknown as CallNote[];
  await prisma.firstWinBuild.update({
    where: { id: buildId },
    data: {
      ...(change.outcome ? { outcome: change.outcome, outcomeAt: now } : {}),
      ...(change.note
        ? { callNotes: json([...notes, { at: now.toISOString(), text: change.note }]) }
        : {}),
    },
  });
  return true;
}

export async function saveEntry(
  entry: Omit<Extract<z.infer<typeof businessSchema>, { action: "entry" }>, "action">,
): Promise<void> {
  await prisma.businessEntry.create({
    data: {
      kind: entry.kind,
      amount: entry.amount,
      note: entry.note ?? "",
      buildId: entry.id ?? null,
      on: entry.on ?? new Date(),
    },
  });
}

type ScoreBuild = {
  createdAt: Date;
  contactSavedAt: Date | null;
  bookingVerifiedAt: Date | null;
  completedAt: Date | null;
  status: string;
  outcome: string | null;
  outcomeAt: Date | null;
  costUsd: number;
};
type ScoreEntry = { kind: string; amount: number; on: Date; buildId: string | null };

export type Score = {
  steps: { name: string; count: number }[];
  adSpend: number;
  aiCost: number;
  otherCost: number;
  collected: number;
  profit: number;
  ownerHours: number;
  /** Ads and AI spent for each client won. Null until one is won. */
  costPerClient: number | null;
  /** Collected from each client within 30 days of winning them. Null until 30 days are known. */
  first30PerClient: number | null;
  hoursPer1000: number | null;
};

/** Counts requests that started in the period, and money dated in it. */
export function score(
  builds: readonly (ScoreBuild & { id: string })[],
  entries: readonly ScoreEntry[],
  since: Date,
): Score {
  const inside = builds.filter((build) => build.createdAt >= since);
  const money = entries.filter((entry) => entry.on >= since);
  const sum = (kind: string) =>
    money.filter((entry) => entry.kind === kind).reduce((total, entry) => total + entry.amount, 0);
  const count = (test: (build: ScoreBuild) => boolean) => inside.filter(test).length;
  const won = inside.filter((build) => build.outcome === "won");
  const adSpend = sum("ad_spend");
  const aiCost = inside.reduce((total, build) => total + build.costUsd, 0);
  const otherCost = sum("other_cost");
  const collected = sum("collected");
  const ownerHours = sum("owner_hours");
  const first30 = won.reduce((total, build) => {
    const until = (build.outcomeAt?.getTime() ?? 0) + 30 * DAY_MS;
    return (
      total +
      entries
        .filter((e) => e.kind === "collected" && e.buildId === build.id && e.on.getTime() <= until)
        .reduce((part, entry) => part + entry.amount, 0)
    );
  }, 0);
  return {
    steps: [
      { name: "Started the questions", count: inside.length },
      { name: "Finished and left details", count: count((b) => b.contactSavedAt !== null) },
      { name: "Booked a call", count: count((b) => b.bookingVerifiedAt !== null) },
      {
        name: "Showed up",
        count: count((b) => ["showed", "won", "lost"].includes(b.outcome ?? "")),
      },
      { name: "Bought", count: won.length },
    ],
    adSpend,
    aiCost,
    otherCost,
    collected,
    profit: collected - adSpend - aiCost - otherCost,
    ownerHours,
    costPerClient: won.length > 0 ? (adSpend + aiCost) / won.length : null,
    first30PerClient: won.length > 0 ? first30 / won.length : null,
    hoursPer1000: collected > 0 ? ownerHours / (collected / 1000) : null,
  };
}

export type Learned = {
  id: string;
  company: string | null;
  looksAfter: string;
  teamSize: string;
  budget: string;
  source: string;
  wants: string;
  first: string;
  today: string;
  software: string[];
  later: string[];
  built: string | null;
  changes: string[];
  outcome: string | null;
  callNotes: string[];
  answers: { question: string; answer: string }[];
  at: string;
};

/** Everything people told us, newest first. Unfinished interviews count too. */
export async function business(days: number, now = new Date()) {
  const since = new Date(now.getTime() - days * DAY_MS);
  const [builds, entries, parts] = await Promise.all([
    prisma.firstWinBuild.findMany({
      orderBy: { createdAt: "desc" },
      include: { changes: true },
    }),
    prisma.businessEntry.findMany({ orderBy: { on: "desc" } }),
    listParts(),
  ]);
  const learned = builds.flatMap((build): Learned[] => {
    const turns = turnsOf(build);
    const answered = turns.filter((turn) => turn.answer !== null);
    if (answered.length === 0) return [];
    const brief = briefOf(build);
    const contact = contactOf(build);
    const source = build.attribution as Record<string, string>;
    return [
      {
        id: build.id,
        company: contact?.company ?? null,
        looksAfter: answerLabel("kind", answersFor(turns, "kind")),
        teamSize: contact ? optionLabel(TEAM_SIZES, contact.teamSize) : "",
        budget: answerLabel("budget", answersFor(turns, "budget")),
        // Each ad has its own campaign name, so this says which ad brought them.
        source: [
          source[ATTRIBUTION_KEYS.utmSource] ??
            source[ATTRIBUTION_KEYS.referrerHost] ??
            source[ATTRIBUTION_KEYS.channel],
          source[ATTRIBUTION_KEYS.utmCampaign],
        ]
          .filter(Boolean)
          .join(" / "),
        wants: answersFor(turns, "wins"),
        first: brief?.firstWin.title ?? answersFor(turns, "priority"),
        today: brief?.firstWin.today ?? answersFor(turns, "today"),
        software: brief?.software.map((item) => item.name) ?? [],
        later: brief?.laterWins.map((win) => win.title) ?? [],
        built: build.completedAt && build.status !== "failed" ? (brief?.oneLine ?? null) : null,
        changes: build.changes.map((change) => change.text),
        outcome: build.outcome,
        callNotes: (build.callNotes as unknown as CallNote[]).map((item) => item.text),
        answers: answered.map((turn) => ({
          question: turn.question,
          answer: answerLabel(turn.topic, turn.answer ?? ""),
        })),
        at: build.createdAt.toISOString(),
      },
    ];
  });
  return { days, score: score(builds, entries, since), learned, parts };
}
