import type { BookingProblem } from "@/lib/first-win/booking";
import { getResend } from "@/lib/resend";
import { siteConfig } from "@/lib/site-config";

export type Notice =
  | { kind: "booked"; company: string; title: string; callAt: Date; filesExpireAt: Date | null }
  | { kind: "ready"; company: string; title: string; callAt: Date | null }
  | { kind: "failed"; company: string; title: string; callAt: Date | null; error: string }
  | {
      kind: "changed" | "change_failed";
      company: string;
      title: string;
      change: string;
      result: string;
    }
  | { kind: "not_ready"; company: string; title: string; callAt: Date | null; reason: string }
  | { kind: "unverified"; company: string; title: string; reason: BookingProblem }
  | { kind: "call_lost"; company: string; title: string; reason: BookingProblem };

const REASONS: Record<BookingProblem, string> = {
  missing_key: "CAL_API_KEY isn't set on the website, so the booking couldn't be checked.",
  unavailable: "Cal.com didn't answer. The site will check again by itself.",
  not_found: "Cal.com doesn't have that booking.",
  wrong_event: "It was booked on a different event.",
  email_mismatch: "The booking uses a different email from the one in the interview.",
  not_confirmed: "The booking is still waiting to be confirmed in Cal.com.",
  cancelled: "The call was cancelled.",
  past: "The call time has already passed.",
};

function when(date: Date | null): string {
  if (!date) return "no call time";
  return `${new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }).format(date)} UTC`;
}

/** Plain text only, so nothing a prospect typed can become a link or markup. */
export function renderNotice(notice: Notice): { subject: string; text: string } {
  const admin = `Open it: ${siteConfig.url}/admin/first-win`;
  const what = `${notice.company}: ${notice.title}`;
  switch (notice.kind) {
    case "booked": {
      const late =
        notice.filesExpireAt && notice.callAt > notice.filesExpireAt
          ? `\n\nTheir files are deleted on ${when(notice.filesExpireAt)}, before the call. Ask them to pick an earlier time.`
          : "";
      return {
        subject: `First Win booked: ${notice.company}`,
        text: `${what}\n\nCall: ${when(notice.callAt)}. It's in the build queue.${notice.filesExpireAt ? "" : " They sent no files, so it will use sample data."}${late}\n\n${admin}`,
      };
    }
    case "ready":
      return {
        subject: `First Win ready: ${notice.company}`,
        text: `${what}\n\nIt's built and every check passed. Call: ${when(notice.callAt)}.\n\n${admin}`,
      };
    case "failed":
      return {
        subject: `First Win failed: ${notice.company}`,
        text: `${what}\n\nCall: ${when(notice.callAt)}.\nWhat happened: ${notice.error}\n\n${admin}`,
      };
    case "changed":
      return {
        subject: `Change is in: ${notice.company}`,
        text: `${what}\n\nYou asked: ${notice.change}\n\nIt's in the demo now, and every check passed again.\n\n${admin}`,
      };
    case "change_failed":
      return {
        subject: `Change didn't work: ${notice.company}`,
        text: `${what}\n\nYou asked: ${notice.change}\n\n${notice.result}\n\nThe demo is still the version from before, and it still works.\n\n${admin}`,
      };
    case "not_ready":
      return {
        subject: `NOT READY for your call: ${notice.company}`,
        text: `${what}\n\nCall: ${when(notice.callAt)}.\n${notice.reason}\n\n${admin}`,
      };
    case "unverified":
      return {
        subject: `First Win needs a look: ${notice.company}`,
        text: `${what}\n\nThey booked a call, but it isn't queued. ${REASONS[notice.reason]}\n\n${admin}`,
      };
    case "call_lost":
      return {
        subject: `First Win taken out of the queue: ${notice.company}`,
        text: `${what}\n\n${REASONS[notice.reason]} Nothing will be built unless they book again.\n\n${admin}`,
      };
  }
}

/** Emails Nolan. A failed email never blocks the prospect or the runner. */
export async function notify(notice: Notice): Promise<void> {
  const { subject, text } = renderNotice(notice);
  try {
    const { error } = await getResend().emails.send({
      from: process.env.RESEND_FROM_EMAIL ?? "Prestyj <scripts@prestyj.com>",
      to: process.env.FIRST_WIN_NOTIFY_EMAIL || "nolan@prestyj.com",
      subject: subject.replace(/\s+/g, " ").slice(0, 200),
      text,
    });
    if (error)
      console.error(`[first-win] ${notice.kind} email rejected:`, error.name, error.message);
  } catch (error) {
    console.error(
      `[first-win] ${notice.kind} email failed:`,
      error instanceof Error ? error.name : "unknown",
    );
  }
}
