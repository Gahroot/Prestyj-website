export type ProofStage = "In production" | "Live" | "Reference architecture";

export type ProofRecord = {
  name: string;
  audience: string;
  stage: ProofStage;
  delivered: string;
  controls: readonly string[];
  evidence: string;
};

/**
 * Anonymized proof grounded in the inspected project repositories.
 * `evidence` is internal review context and is not rendered publicly.
 */
export const proofRecords: readonly ProofRecord[] = [
  {
    name: "Fund administration platform",
    audience: "Real estate investment fund",
    stage: "In production",
    delivered:
      "Fund values in several currencies, performance figures and a portal for investors. It replaced a ten-year-old system one piece at a time.",
    controls: [
      "Every field checked against the old system",
      "Each step could be undone",
      "Investors see only their own records",
    ],
    evidence: "Project source, reviewed internally",
  },
  {
    name: "Sensitive screening and investigations",
    audience: "Teams handling sensitive cases",
    stage: "In production",
    delivered:
      "Screening and investigation work in one place, with the evidence attached. Nothing goes out until a named reviewer approves it.",
    controls: [
      "Each client’s records kept separate",
      "A history that shows if it’s been altered",
      "A person approves every release",
    ],
    evidence: "Project source, reviewed internally",
  },
  {
    name: "Phone and text inquiries",
    audience: "Brokerage and sales teams",
    stage: "Live",
    delivered:
      "AI answers the phone, asks the right questions, books the meeting and passes it to your team with a full transcript.",
    controls: [
      "Recording follows consent",
      "Your rules decide who gets the call",
      "Complete transcript",
    ],
    evidence: "Project source, reviewed internally",
  },
  {
    name: "Ads and creative work",
    audience: "Marketing teams",
    stage: "Live",
    delivered:
      "Makes creative, publishes it to several platforms and manages the ads from one place. Nothing publishes without approval.",
    controls: [
      "Approval before anything publishes",
      "Every version kept",
      "The right format for each platform",
    ],
    evidence: "Project source, reviewed internally",
  },
] as const;
