import type { Brief } from "@/lib/first-win/brief-schema";
import { DECIDERS, optionLabel, TEAM_SIZES, TIMINGS, type Contact } from "@/lib/first-win/contact";
import { answerLabel, answersFor, type Turn } from "@/lib/first-win/interview";

const CRM_BASE_URL = "https://backend-api-production-b536.up.railway.app";

/** Records a qualified prospect as a CRM lead. Never triggers a call or text. */
export async function sendToCrm(input: {
  contact: Contact;
  brief: Brief;
  turns: readonly Turn[];
  attribution: Record<string, string>;
}): Promise<boolean> {
  const { contact, brief, turns, attribution } = input;
  const [firstName = contact.name, ...rest] = contact.name.split(/\s+/);
  const notes = [
    "First Win (/first-win)",
    `Company: ${contact.company}`,
    `Role: ${contact.role}`,
    `Looks after: ${answerLabel("kind", answersFor(turns, "kind"))}`,
    `Team: ${optionLabel(TEAM_SIZES, contact.teamSize)}`,
    `Who decides: ${optionLabel(DECIDERS, contact.decider)}`,
    `Timing: ${optionLabel(TIMINGS, contact.timing)}`,
    `Budget for the rest: ${answerLabel("budget", answersFor(turns, "budget"))}`,
    `First win: ${brief.firstWin.title}`,
    ...Object.entries(attribution).map(([key, value]) => `${key}: ${value}`),
  ].join("\n");
  try {
    const response = await fetch(
      `${process.env.FIRST_WIN_CRM_BASE_URL || CRM_BASE_URL}/api/v1/p/demo/leads`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: firstName,
          last_name: rest.join(" ") || undefined,
          email: contact.email,
          company_name: contact.company,
          notes,
          source: "first-win",
          trigger_call: false,
          trigger_text: false,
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
