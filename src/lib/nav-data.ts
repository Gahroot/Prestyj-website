export type NavItem = Readonly<{ href: string; label: string; description?: string }>;
export type NavGroup = Readonly<{ label: string; items: readonly NavItem[] }>;

export type CtaLink = {
  href: string;
  label: string;
  variant: "primary" | "secondary";
};

export const primaryCta: CtaLink = {
  href: "/book-demo",
  label: "Bring us a question",
  variant: "primary",
};

export const secondaryCta: CtaLink = {
  href: "/examples",
  label: "See a sample answer",
  variant: "secondary",
};

export const audienceLinks: readonly NavItem[] = [
  {
    href: "/for/owner-operators",
    label: "Property operators",
    description: "Leases, bills, owners and tenants that don’t agree.",
  },
  {
    href: "/for/investment-funds",
    label: "Investment firms",
    description: "Quarter-end, investor questions and fund records.",
  },
  {
    href: "/for/family-offices",
    label: "Family offices",
    description: "Money, privacy and who’s allowed to see what.",
  },
  {
    href: "/for/client-operations",
    label: "Client operations",
    description: "Different rules for every client, kept straight.",
  },
  {
    href: "/for/commercial-brokerages",
    label: "Commercial brokerages",
    description: "Every inquiry answered and passed on properly.",
  },
];

export const buildLinks: readonly NavItem[] = [
  {
    href: "/platform",
    label: "How it works",
    description: "Your systems, your rules, your people in charge.",
  },
  {
    href: "/custom-software-development",
    label: "Custom software",
    description: "Built around how your firm actually works.",
  },
  {
    href: "/custom-ai-agents",
    label: "Custom AI agents",
    description: "Recurring work done, then checked by a person.",
  },
  {
    href: "/connectors",
    label: "Connectors",
    description: "Connect Claude or ChatGPT to your own systems.",
  },
  {
    href: "/capabilities/deal-diligence",
    label: "Deal diligence",
    description: "Deal documents read, checked and sourced.",
  },
  {
    href: "/capabilities/fund-operations",
    label: "Fund operations",
    description: "Quarter-end, NAV, fees and allocations.",
  },
  {
    href: "/capabilities/investor-reporting",
    label: "Investor reporting",
    description: "Investor questions, statements and letters.",
  },
  {
    href: "/capabilities/portfolio-intelligence",
    label: "Portfolio intelligence",
    description: "Answers across property, lease and debt records.",
  },
  {
    href: "/capabilities/origination",
    label: "Origination",
    description: "Every inquiry answered, booked and handed over.",
  },
  {
    href: "/capabilities/listing-media",
    label: "Listing media",
    description: "Listing and campaign material, approved first.",
  },
];

export const navLinks: readonly (NavItem | NavGroup)[] = [
  { href: "/examples", label: "Sample answers" },
  { label: "Who we help", items: audienceLinks },
  { label: "What we build", items: buildLinks },
  { href: "/results", label: "Our work" },
  { href: "/pricing", label: "Pricing" },
  { href: "/research", label: "Research" },
];

export function isNavGroup(link: NavItem | NavGroup): link is NavGroup {
  return "items" in link;
}
