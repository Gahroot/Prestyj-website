export type Passage = Readonly<{ text: string; decides?: boolean }>;

export type ExampleSource = Readonly<{
  id: string;
  title: string;
  /** What this document contributes to the answer. */
  part: string;
  location: string;
  date: string;
  passages: readonly Passage[];
}>;

export type SampleExample = Readonly<{
  slug: string;
  setting: string;
  question: string;
  /** The short answer, readable on its own. */
  verdict: string;
  answer: string;
  rule: string;
  sources: readonly ExampleSource[];
  unsure: string;
  next: Readonly<{ owner: string; action: string }>;
  /** What someone without permission sees instead. Contains no protected facts. */
  withheld?: Readonly<{
    allowedRole: string;
    otherRole: string;
    verdict: string;
    answer: string;
    next: string;
  }>;
  audience: Readonly<{ href: string; label: string }>;
}>;

/** Fictional firms, people, documents and figures. Not client work or live output. */
export const examples: readonly SampleExample[] = [
  {
    slug: "roof-replacement",
    setting: "Property operations",
    question: "Can we charge the tenant for this roof replacement?",
    verdict: "No.",
    answer:
      "The signed amendment takes roof replacement off this tenant’s bill, even though the original lease allows capital costs.",
    rule: "When a signed amendment and the original lease disagree, the amendment wins.",
    sources: [
      {
        id: "lease",
        title: "Original lease",
        part: "Says yes",
        location: "Section 7.2, Operating costs",
        date: "Signed March 4, 2019",
        passages: [
          {
            text: "Tenant shall pay its share of Operating Costs, including capital repairs and replacements to the Building.",
          },
        ],
      },
      {
        id: "amendment",
        title: "Second amendment",
        part: "Changes the answer",
        location: "Section 3, Roof",
        date: "Signed August 18, 2023",
        passages: [
          { text: "Notwithstanding Section 7.2 of the Lease, " },
          {
            text: "the cost of replacing the roof shall be paid by Landlord and shall not be included in Operating Costs.",
            decides: true,
          },
          { text: " All other terms of the Lease remain in effect." },
        ],
      },
    ],
    unsure:
      "This covers replacing the roof. Patching or repairing it is a separate question, and the amendment doesn’t mention it.",
    next: {
      owner: "Property manager",
      action: "Keep the roof invoice out of this tenant’s year-end bill.",
    },
    audience: { href: "/for/owner-operators", label: "More for property operators" },
  },
  {
    slug: "statement-to-adviser",
    setting: "Family office or fund",
    question: "Can we send the December statement to the family’s adviser?",
    verdict: "Hold it for review.",
    answer:
      "The adviser’s authorization ended December 15. No renewal has been verified, so the statement stays where it is.",
    rule: "Statements go to an outside adviser only while a current written authorization is on file.",
    sources: [
      {
        id: "consent",
        title: "Family authorization form",
        part: "Changes the answer",
        location: "Page 2, Term",
        date: "Signed December 15, 2025",
        passages: [
          { text: "The adviser named above may receive monthly statements. " },
          {
            text: "This authorization ends on December 15, 2026 unless the family renews it in writing.",
            decides: true,
          },
        ],
      },
      {
        id: "policy",
        title: "Firm release rules",
        part: "Sets the rule",
        location: "Section 2, Outside advisers",
        date: "In force since January 6, 2025",
        passages: [
          {
            text: "Before releasing a statement to an outside adviser, confirm that a written authorization is current on the day it is sent.",
          },
        ],
      },
    ],
    unsure:
      "A renewal may have been signed but not filed. We found no copy, which isn’t proof that none exists.",
    next: {
      owner: "Family relationship lead",
      action:
        "Ask the family for a written renewal, or confirm the adviser should no longer get it.",
    },
    withheld: {
      allowedRole: "Relationship lead",
      otherRole: "Colleague without access",
      verdict: "This one needs a reviewer.",
      answer:
        "You don’t have access to this family’s records, so the reason isn’t shown here. Please don’t send anything yet.",
      next: "Ask the relationship lead to review it. If someone is waiting, you can say you’re checking and will come back to them.",
    },
    audience: { href: "/for/family-offices", label: "More for family offices" },
  },
  {
    slug: "release-client-report",
    setting: "Client operations",
    question: "Can we release this client’s report today?",
    verdict: "Not yet. One approval is missing.",
    answer: "This client requires two reviewers, even though your standard process requires one.",
    rule: "A client’s written instruction replaces the standard process for that client.",
    sources: [
      {
        id: "instruction",
        title: "Client instruction letter",
        part: "Changes the answer",
        location: "Paragraph 4, Sign-off",
        date: "Received September 9, 2026",
        passages: [
          {
            text: "Every report must be approved by both the engagement lead and the quality reviewer before it is released to us.",
            decides: true,
          },
        ],
      },
      {
        id: "standard",
        title: "Standard release process",
        part: "Usually applies",
        location: "Step 5, Approval",
        date: "Updated February 2, 2026",
        passages: [{ text: "One reviewer approves the report before release." }],
      },
      {
        id: "approvals",
        title: "Approval record",
        part: "Shows what’s missing",
        location: "This report",
        date: "As of December 18, 2026",
        passages: [
          { text: "Engagement lead: approved December 17, 2026. " },
          { text: "Quality reviewer: no approval recorded.", decides: true },
        ],
      },
    ],
    unsure:
      "The record shows no second approval. If the reviewer approved it by email, that still needs to be recorded.",
    next: {
      owner: "Quality reviewer",
      action: "Review the report and record a decision. Then it can go out.",
    },
    audience: { href: "/for/client-operations", label: "More for client operations" },
  },
  {
    slug: "records-disagree",
    setting: "When the records disagree",
    question: "Which cash balance goes in this month’s owner report?",
    verdict: "We can’t say yet.",
    answer:
      "The bank and the accounts are $12,450 apart, and no rule on file says which one to use. We won’t pick one for you.",
    rule: "No rule found. When two records disagree and nothing says which one wins, a person decides.",
    sources: [
      {
        id: "bank",
        title: "Bank statement",
        part: "First record",
        location: "Operating account, closing balance",
        date: "As of November 30, 2026",
        passages: [{ text: "Closing balance: $284,310.00" }],
      },
      {
        id: "ledger",
        title: "Accounting record",
        part: "Second record",
        location: "Operating account, November",
        date: "As of November 30, 2026",
        passages: [
          { text: "Closing balance: $296,760.00. " },
          {
            text: "November 28: transfer in from reserve account, $12,450.00. Not matched to the bank.",
            decides: true,
          },
        ],
      },
    ],
    unsure:
      "The transfer may simply not have reached the bank yet. The November statement can’t confirm that.",
    next: {
      owner: "Controller",
      action: "Check whether the November 28 transfer arrived, then choose the balance to report.",
    },
    audience: { href: "/for/investment-funds", label: "More for investment firms" },
  },
];

export const exampleSlugs = examples.map((example) => example.slug);

export function getExample(slug: string): SampleExample | undefined {
  return examples.find((example) => example.slug === slug);
}

export function examplePath(slug: string): string {
  return `/examples/${slug}`;
}
