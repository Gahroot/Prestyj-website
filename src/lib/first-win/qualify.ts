import { answersFor, type Turn } from "@/lib/first-win/interview";

export const FIT_REASONS = ["not_our_kind", "budget", "already_used"] as const;
export type FitReason = (typeof FIT_REASONS)[number];

/** What a prospect is told when there is no free build. They still get the written plan. */
export const FIT_REASON_TEXT: Record<FitReason, string> = {
  not_our_kind:
    "Free first wins are for firms that look after other people's money, property or private information.",
  budget: "We save free builds for firms that could pay for the rest if it works.",
  already_used: "Your company has already had its free first win.",
};

/**
 * Who gets a free build: a business that could pay for the rest if it works and hasn't had one.
 * Kind of business, team size, timing and who decides are shown to Nolan but never turn anyone
 * away. "not_our_kind" is only on older records.
 */
export function fitReasons(turns: readonly Turn[], alreadyUsed: boolean): FitReason[] {
  const reasons: FitReason[] = [];
  if (answersFor(turns, "budget") === "under_25k") reasons.push("budget");
  if (alreadyUsed) reasons.push("already_used");
  return reasons;
}
