import type { Brief } from "@/lib/first-win/brief-schema";
import { DECIDERS, optionLabel, TEAM_SIZES, TIMINGS, type Contact } from "@/lib/first-win/contact";
import { answerLabel, answersFor, type Turn } from "@/lib/first-win/interview";

const CRM_BASE_URL = "https://backend-api-production-b536.up.railway.app";

/**
 * Records a qualified prospect in the CRM through the contact-form endpoint, which alerts the team
 * and never calls or texts. Not /demo/leads: that one needs a phone number and calls new leads.
 */
export async function sendToCrm(input: {
  contact: Contact;
  brief: Brief;
  turns: readonly Turn[];
  attribution: Record<string, string>;
}): Promise<boolean> {
  const { contact, brief, turns, attribution } = input;
  const notes = [
    "First Win (/first-win)",
    `Company: ${contact.company}`,
    `Role: ${contact.role}`,
    `Kind of business: ${answerLabel("kind", answersFor(turns, "kind"))}`,
    `Team: ${optionLabel(TEAM_SIZES, contact.teamSize)}`,
    `Who decides: ${optionLabel(DECIDERS, contact.decider)}`,
    `Timing: ${optionLabel(TIMINGS, contact.timing)}`,
    `Budget for the rest: ${answerLabel("budget", answersFor(turns, "budget"))}`,
    `First win: ${brief.firstWin.title}`,
    ...Object.entries(attribution).map(([key, value]) => `${key}: ${value}`),
  ].join("\n");
  try {
    const response = await fetch(
      `${process.env.FIRST_WIN_CRM_BASE_URL || CRM_BASE_URL}/api/v1/p/demo/contact`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: contact.name.slice(0, 200),
          email: contact.email,
          phone_number: null,
          message: notes.slice(0, 4000),
          page: "prestyj.com/first-win",
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) console.error("[first-win] CRM rejected the lead", response.status);
    return response.ok;
  } catch {
    console.error("[first-win] CRM unavailable");
    return false;
  }
}
