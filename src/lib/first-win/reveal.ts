import type { FirstWinStatus } from "@/lib/first-win/status";

/**
 * The public link's life. Nolan asks, the runner acts and reports back:
 * none -> open_requested -> open -> close_requested -> closed.
 * Closing also deletes the runner's copy, so a closed build can't be opened again.
 */
export type RevealState = "none" | "open_requested" | "open" | "close_requested" | "closed";

export function canReveal(status: FirstWinStatus, state: RevealState): boolean {
  return (status === "ready" || status === "revealed") && state === "none";
}

export function canClose(status: FirstWinStatus, state: RevealState): boolean {
  return (
    (status === "ready" || status === "revealed") &&
    (state === "none" || state === "open_requested" || state === "open")
  );
}

/** What the runner's report means. Null url: its copy is gone. A url: the link is live. */
export function afterPublicUrl(
  status: FirstWinStatus,
  state: RevealState,
  url: string | null,
): { revealState: RevealState; status: FirstWinStatus; publicUrl: string | null } | null {
  if (url === null) return { revealState: "closed", status, publicUrl: null };
  if (state === "open_requested" || state === "open") {
    return {
      revealState: "open",
      status: status === "ready" ? "revealed" : status,
      publicUrl: url,
    };
  }
  // Nolan closed it while the link was opening. Keep the close request standing.
  if (state === "close_requested") return { revealState: state, status, publicUrl: url };
  return null;
}
