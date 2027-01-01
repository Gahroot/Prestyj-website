/** Who carries a step once the software is in place. */
export type StepOwner = "Prestyj" | "Your team";

export type ManualJob = Readonly<{
  /** Stable URL hash, so a partner can link straight to one job. */
  id: string;
  /** What someone in the office actually says. */
  said: string;
  label: string;
  setting: string;
  byHand: readonly string[];
  withPrestyj: readonly Readonly<{ owner: StepOwner; step: string }>[];
  result: Readonly<{
    title: string;
    rows: readonly Readonly<{ label: string; value: string; flag?: boolean }>[];
    decision: string;
  }>;
  relief: string;
}>;

/** Made-up firms and figures. Each job runs from the trigger to the decision a person makes. */
export const manualJobs: readonly ManualJob[] = [
  {
    id: "chasing",
    said: "Who still owes me last month’s numbers?",
    label: "Chasing numbers",
    setting: "Monthly owner report, six properties",
    byHand: [
      "Email six managers and ask for their figures.",
      "Remind the two who haven’t replied.",
      "Copy each answer into the master spreadsheet.",
      "Find out one of them sent the wrong month. Start again.",
    ],
    withPrestyj: [
      { owner: "Prestyj", step: "Collects each property’s figures from the system they live in." },
      { owner: "Prestyj", step: "Checks every figure is for the right month." },
      { owner: "Prestyj", step: "Asks only the person whose figures are missing." },
      { owner: "Your team", step: "Looks at what stands out, then approves the report." },
    ],
    result: {
      title: "November owner report",
      rows: [
        { label: "Figures in and checked", value: "5 of 6" },
        { label: "Mill Road", value: "Missing. Site manager asked today", flag: true },
        { label: "Elm Court repairs", value: "$18,400, up from $3,150", flag: true },
      ],
      decision: "Elm Court needs a look before this goes to the owner.",
    },
    relief: "You open one report, not six email threads.",
  },
  {
    id: "reconciling",
    said: "Why don’t these two totals match?",
    label: "Reconciling records",
    setting: "Rent records against the accounts, 48 units",
    byHand: [
      "Export both reports and line them up by hand.",
      "Hunt for the row that’s different.",
      "Ask around until someone remembers why.",
      "Fix the report and hope the fix gets written down.",
    ],
    withPrestyj: [
      { owner: "Prestyj", step: "Matches both records unit by unit." },
      { owner: "Prestyj", step: "Finds the difference and the document that explains it." },
      { owner: "Your team", step: "Decides which record is right." },
      { owner: "Prestyj", step: "Keeps a note of the decision and who made it." },
    ],
    result: {
      title: "December rent check",
      rows: [
        { label: "Rent records", value: "$212,600" },
        { label: "Accounts", value: "$212,330" },
        { label: "Unit 12", value: "$270 apart", flag: true },
      ],
      decision:
        "The signed renewal raised Unit 12’s rent on December 1. The accounts still show the old rent. Nothing changes until you confirm.",
    },
    relief: "You know why they differ before anyone asks.",
  },
  {
    id: "retyping",
    said: "Didn’t I already type this in?",
    label: "Entering it twice",
    setting: "New client, three systems",
    byHand: [
      "Read the signed form.",
      "Type the details into the client list.",
      "Type them again into billing.",
      "Type them again to set up the document folder.",
    ],
    withPrestyj: [
      { owner: "Prestyj", step: "Reads the signed form once." },
      { owner: "Prestyj", step: "Prepares the client record, billing record and folder." },
      { owner: "Prestyj", step: "Points out anything that doesn’t agree." },
      { owner: "Your team", step: "Confirms the details. Only then are they saved." },
    ],
    result: {
      title: "New client setup",
      rows: [
        { label: "Client record", value: "Ready to save" },
        { label: "Billing and folder", value: "Ready to save" },
        { label: "Home address", value: "Form and ID don’t match", flag: true },
      ],
      decision: "Confirm the address once. All three records use the same answer.",
    },
    relief: "You check it once. Nobody types it three times.",
  },
  {
    id: "following-up",
    said: "Did anyone ever finish that?",
    label: "Following up",
    setting: "Open items across a busy office",
    byHand: [
      "Keep a list of what’s still open, in your head or a notebook.",
      "Ask each person where their part stands.",
      "Chase the same supplier a third time.",
      "Find the forgotten one when it becomes a problem.",
    ],
    withPrestyj: [
      { owner: "Prestyj", step: "Keeps track of every open item and who has it." },
      { owner: "Prestyj", step: "Sends the reminders you’ve approved, when you’ve said to." },
      { owner: "Prestyj", step: "Tells you when something is stuck, and why." },
      { owner: "Your team", step: "Steps in on the few that need a person." },
    ],
    result: {
      title: "Open items this week",
      rows: [
        { label: "Finished", value: "9 of 11" },
        { label: "Supplier insurance", value: "Asked twice, no reply", flag: true },
        { label: "Lease approval", value: "Waiting on a partner since Tuesday", flag: true },
      ],
      decision: "Two items need a call from you. The rest are done.",
    },
    relief: "You stop being the reminder system.",
  },
];
