export const FIRST_WIN_STATUSES = [
  "interviewing",
  "brief_ready",
  "confirmed",
  "files_ready",
  "booked",
  "building",
  "ready",
  "revealed",
  "failed",
  "not_a_fit",
  "expired",
] as const;
export type FirstWinStatus = (typeof FIRST_WIN_STATUSES)[number];

/** Every allowed move. Anything not listed here is refused. */
const TRANSITIONS: Record<FirstWinStatus, readonly FirstWinStatus[]> = {
  interviewing: ["brief_ready", "not_a_fit", "expired"],
  brief_ready: ["confirmed", "expired"],
  confirmed: ["brief_ready", "files_ready", "expired"],
  // Back to confirmed when they change files; booked only after Cal.com confirms the call.
  // not_a_fit only when their company books its free build in the same moment.
  files_ready: ["confirmed", "booked", "not_a_fit", "expired"],
  // Back to files_ready when the call is cancelled.
  booked: ["building", "files_ready", "failed", "expired"],
  // Back to booked when a lease runs out and an attempt is left.
  building: ["ready", "failed", "booked"],
  ready: ["revealed", "expired"],
  revealed: ["expired"],
  failed: ["booked", "expired"],
  not_a_fit: ["expired"],
  expired: [],
};

export function canTransition(from: FirstWinStatus, to: FirstWinStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** The statuses that may move to `to`. Used as the guard in every status update. */
export function statusesBefore(to: FirstWinStatus): FirstWinStatus[] {
  return FIRST_WIN_STATUSES.filter((from) => canTransition(from, to));
}
