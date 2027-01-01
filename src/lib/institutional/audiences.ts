import type { CapabilitySlug } from "@/lib/institutional/capabilities";

export type AudienceSlug =
  | "investment-funds"
  | "commercial-brokerages"
  | "owner-operators"
  | "family-offices"
  | "client-operations";

export type Audience = {
  slug: AudienceSlug;
  navLabel: string;
  searchTitle: string;
  title: string;
  description: string;
  recognized: readonly string[];
  outcomes: readonly string[];
  capabilities: readonly CapabilitySlug[];
  systems: readonly string[];
  /** Builds outside real estate that fit this audience. */
  builds?: readonly Readonly<{ href: string; label: string; description: string }>[];
  /** Sample answer shown on the page. */
  exampleSlug: string;
  cta: string;
};

export const audiences: readonly Audience[] = [
  {
    slug: "investment-funds",
    navLabel: "Investment funds",
    searchTitle: "AI Agents for Real Estate Investment Funds",
    title: "More assets should not mean a larger quarter-end fire drill.",
    description:
      "For real estate investment funds from $500M AUM that need faster deal work, explainable fund operations, and investor answers that hold up under review.",
    recognized: [
      "The waterfall lives in one model only one person wants to touch.",
      "The same LP question is answered differently by three teams.",
      "Quarter-end starts with a reconciliation of reconciliations.",
      "The IC packet is polished, but nobody can find the source for one assumption.",
    ],
    outcomes: [
      "Close the quarter with every figure traceable.",
      "Walk the waterfall tier by tier.",
      "Clear diligence with the evidence attached.",
      "Answer each LP inside the correct fund and investor boundary.",
    ],
    capabilities: [
      "fund-operations",
      "investor-reporting",
      "deal-diligence",
      "portfolio-intelligence",
    ],
    systems: [
      "General ledger",
      "Fund administrator",
      "VDR",
      "LPA",
      "Investor portal",
      "Bank feeds",
    ],
    exampleSlug: "statement-to-adviser",
    cta: "Bring us the question that slows down every quarter.",
  },
  {
    slug: "commercial-brokerages",
    navLabel: "Commercial brokerages",
    searchTitle: "AI Agents for Commercial Real Estate Brokerages",
    title: "The next assignment rarely arrives during office hours.",
    description:
      "For commercial brokerage teams that need every inquiry covered, every prospect qualified, and every listing package moving without adding another coordination layer.",
    recognized: [
      "After-hours listing calls depend on whoever notices first.",
      "The broker receives a phone number, not the context behind it.",
      "Property facts change after the campaign is already in production.",
      "Follow-up quality changes with the person working the queue.",
    ],
    outcomes: [
      "Answer and qualify every inbound.",
      "Book the right broker with the context attached.",
      "Keep listing materials current and on brand.",
      "See the complete record of every call, text, and handoff.",
    ],
    capabilities: ["origination", "listing-media", "deal-diligence"],
    systems: [
      "Phone",
      "CRM",
      "Calendar",
      "Listing database",
      "Email",
      "Approved property materials",
    ],
    exampleSlug: "release-client-report",
    cta: "Bring us one listing and what happens when someone calls about it.",
  },
  {
    slug: "owner-operators",
    navLabel: "Property operators",
    searchTitle: "AI Agents for CRE Owner-Operators",
    title: "One property question shouldn’t take three people to answer.",
    description:
      "For commercial real estate owners and operators whose property, lease, debt and owner records have outgrown the spreadsheet joining them together.",
    recognized: [
      "The model and the property system disagree at the worst possible moment.",
      "Lease and debt questions start with a request to three departments.",
      "A point-in-time answer changes depending on when each export ran.",
      "Portfolio reporting still depends on manual copy and paste.",
    ],
    outcomes: [
      "Trust one point-in-time answer across the portfolio.",
      "Surface conflicts before they reach the owner report.",
      "Watch lease and debt events without rebuilding a workbook.",
      "Preserve the source and effective date behind every answer.",
    ],
    capabilities: [
      "portfolio-intelligence",
      "fund-operations",
      "investor-reporting",
      "deal-diligence",
    ],
    systems: [
      "Property management",
      "Lease abstracts",
      "Debt schedules",
      "Models",
      "Bank feeds",
      "Owner reports",
    ],
    exampleSlug: "roof-replacement",
    cta: "Bring us the property question nobody can answer quickly.",
  },
  {
    slug: "family-offices",
    navLabel: "Family offices",
    searchTitle: "Custom Software for Family Offices",
    title: "The family trusts you to get it right. Your files don’t make it easy.",
    description:
      "For family offices that answer for a family’s money, property and privacy across banks, advisers, entities and years of paperwork.",
    recognized: [
      "One person knows which adviser is allowed to see what.",
      "The quarterly picture means logging in to every bank and retyping the balances.",
      "A permission expired, and nobody noticed until someone asked.",
      "The family asks a simple question. The answer takes three days of searching.",
    ],
    outcomes: [
      "Know who may see a document before it’s sent.",
      "See every account in one place, with the date each balance was taken.",
      "Hear about an expiring permission while there’s still time to renew it.",
      "Answer the family with the document behind the answer.",
    ],
    capabilities: [],
    systems: [
      "Bank and custodian statements",
      "Accounting",
      "Entity and trust documents",
      "Adviser permissions",
      "Email",
    ],
    builds: [
      {
        href: "/custom-software-development",
        label: "Custom software",
        description: "One place to ask, check and approve, built around how your office works.",
      },
      {
        href: "/custom-ai-agents",
        label: "Custom AI agents",
        description: "Recurring work prepared for a named person to review.",
      },
      {
        href: "/custom-mcp-servers",
        label: "Secure connections to your records",
        description: "Let approved AI tools read your systems with each person’s own permissions.",
      },
    ],
    exampleSlug: "statement-to-adviser",
    cta: "Bring us a question your office answers from memory.",
  },
  {
    slug: "client-operations",
    navLabel: "Client operations",
    searchTitle: "Custom Software for Client Operations Teams",
    title: "Every client has different rules. Your team keeps them in their heads.",
    description:
      "For firms that handle sensitive work for clients, where sending the wrong thing, to the wrong person, at the wrong time has consequences.",
    recognized: [
      "The exception is in an email from last year. One colleague remembers it.",
      "The same client details go into three systems.",
      "A finished report waits because nobody knows whose approval is missing.",
      "You check everything twice, because once it went out wrong.",
    ],
    outcomes: [
      "See each client’s rules when the work is being done, not afterward.",
      "Enter a client’s details once.",
      "Know exactly whose approval is missing.",
      "Show what was released, who approved it and why.",
    ],
    capabilities: [],
    systems: ["Client records", "Document storage", "Email", "Billing", "Project tracking"],
    builds: [
      {
        href: "/ai-operations-agents",
        label: "AI operations agents",
        description: "Intake, checking and follow-up, with exceptions sent to a person.",
      },
      {
        href: "/custom-software-development",
        label: "Custom software",
        description: "Client-specific rules and approvals built into the work itself.",
      },
      {
        href: "/connectors",
        label: "AI connectors",
        description:
          "Connect Claude or ChatGPT to the systems you already use, with access controls.",
      },
    ],
    exampleSlug: "release-client-report",
    cta: "Bring us the client rule everyone is afraid to forget.",
  },
] as const;

export function getAudience(slug: string): Audience | undefined {
  return audiences.find((audience) => audience.slug === slug);
}
