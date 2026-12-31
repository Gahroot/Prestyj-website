import { z } from "zod";

import { CAL_LINK } from "@/components/booking/cal-link";

const CAL_API_VERSION = "2026-02-25";
const MAX_RESCHEDULES = 6;

export const bookingUidSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{6,100}$/);

const calBookingSchema = z.object({
  uid: z.string(),
  status: z.string(),
  start: z.string(),
  rescheduledToUid: z.string().nullish(),
  eventType: z.object({ slug: z.string().nullish() }).nullish(),
  hosts: z.array(z.object({ username: z.string().nullish() })).default([]),
  attendees: z.array(z.object({ email: z.string().nullish() })).default([]),
});
export type CalBooking = z.infer<typeof calBookingSchema>;

export type BookingProblem =
  | "missing_key"
  | "unavailable"
  | "not_found"
  | "wrong_event"
  | "email_mismatch"
  | "not_confirmed"
  | "cancelled"
  | "past";
export type BookingCheck =
  | { ok: true; uid: string; callAt: Date }
  | { ok: false; reason: BookingProblem };

/** The rules, with no network: right event, right person, confirmed, still ahead. */
export function checkBooking(booking: CalBooking, email: string, now: Date): BookingCheck {
  const [username, slug] = CAL_LINK.split("/");
  const callAt = new Date(booking.start);
  if (
    booking.eventType?.slug !== slug ||
    !booking.hosts.some((host) => host.username === username)
  ) {
    return { ok: false, reason: "wrong_event" };
  }
  if (!booking.attendees.some((person) => person.email?.trim().toLowerCase() === email)) {
    return { ok: false, reason: "email_mismatch" };
  }
  if (booking.status === "cancelled" || booking.status === "rejected") {
    return { ok: false, reason: "cancelled" };
  }
  if (booking.status !== "accepted") return { ok: false, reason: "not_confirmed" };
  if (!(callAt.getTime() > now.getTime())) return { ok: false, reason: "past" };
  return { ok: true, uid: booking.uid, callAt };
}

/** Looks the booking up in Cal.com, following it to its new time when it was rescheduled. */
export async function verifyBooking(
  uid: string,
  email: string,
  now: Date = new Date(),
): Promise<BookingCheck> {
  const key = process.env.CAL_API_KEY;
  if (!key) return { ok: false, reason: "missing_key" };
  const base = process.env.CAL_API_BASE_URL || "https://api.cal.com";
  let current = uid;
  for (let hop = 0; hop < MAX_RESCHEDULES; hop++) {
    let body: unknown;
    try {
      const response = await fetch(`${base}/v2/bookings/${encodeURIComponent(current)}`, {
        headers: { Authorization: `Bearer ${key}`, "cal-api-version": CAL_API_VERSION },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (response.status === 404 || response.status === 400) {
        return { ok: false, reason: "not_found" };
      }
      if (!response.ok) {
        console.error("[first-win] Cal.com lookup failed", response.status);
        return { ok: false, reason: "unavailable" };
      }
      body = await response.json();
    } catch {
      console.error("[first-win] Cal.com lookup failed");
      return { ok: false, reason: "unavailable" };
    }
    const parsed = z.object({ data: calBookingSchema }).safeParse(body);
    if (!parsed.success) return { ok: false, reason: "unavailable" };
    const booking = parsed.data.data;
    if (booking.rescheduledToUid && booking.rescheduledToUid !== current) {
      current = booking.rescheduledToUid;
      continue;
    }
    return checkBooking(booking, email, now);
  }
  return { ok: false, reason: "unavailable" };
}
