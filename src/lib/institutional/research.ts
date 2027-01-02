import type { CapabilitySlug } from "@/lib/institutional/capabilities";

/** Which offer an article serves. Omitted = institutional real estate. */
export type ArticleLane = "real-estate" | "connectors" | "custom-builds";

export type ResearchArticle = {
  /** Omitted for real estate articles; set for the connectors and custom AI builds lanes. */
  lane?: ArticleLane;
  /** Service-lane articles: service page slug (path without slash) the CTA points to. */
  service?: string;
  /** Real estate capabilities; empty for service-lane articles. */
  capabilities: readonly CapabilitySlug[];
  topics: readonly string[];
  slug: string;
  category: string;
  title: string;
  description: string;
};

export const researchArticles: readonly ResearchArticle[] = [
  {
    slug: "custom-ai-agents-real-estate",
    capabilities: ["deal-diligence", "fund-operations", "investor-reporting", "origination"],
    topics: ["workflow-selection", "integration", "review-controls"],
    category: "Workflow selection",
    title: "Custom AI Agents for Real Estate: What to Build First",
    description:
      "A practical guide to custom AI agents for real estate funds, commercial brokerages, and owner-operators: workflows, costs, integrations, and review gates.",
  },
  {
    slug: "ai-operating-systems-real-estate",
    capabilities: ["portfolio-intelligence", "fund-operations", "investor-reporting"],
    topics: ["workflow-selection", "integration", "review-controls"],
    category: "Operating model",
    title: "AI Operating Systems for Real Estate: A Buyer's Guide",
    description:
      "What an AI operating system means for institutional real estate: how it differs from a CRM or ERP, which workflows fit, and what to verify before buying.",
  },
  {
    slug: "ai-for-real-estate-investment-funds-exception-queues",
    capabilities: ["portfolio-intelligence"],
    topics: ["exceptions", "source-lineage"],
    category: "Portfolio intelligence",
    title: "Start with exception queues, not a chatbot",
    description:
      "A practical operating model for reconciling fund data, surfacing discrepancies, and routing controlled work.",
  },
  {
    slug: "ai-agents-real-estate-investment-funds",
    capabilities: [
      "deal-diligence",
      "fund-operations",
      "investor-reporting",
      "portfolio-intelligence",
      "origination",
      "listing-media",
    ],
    topics: ["review-controls", "integration"],
    category: "Operating model",
    title: "Where AI agents belong inside a real estate investment fund",
    description:
      "A workflow test for deciding what to automate, what to leave in the system of record, and who must own release.",
  },
  {
    slug: "ai-assisted-quarter-end-close",
    capabilities: ["fund-operations"],
    topics: ["source-lineage", "review-controls"],
    category: "Fund operations",
    title: "An AI-assisted quarter-end close without a black box",
    description:
      "How to preserve transaction lineage, exception handling, and fund-accounting approval while reducing manual assembly.",
  },
  {
    slug: "explainable-distribution-waterfalls",
    capabilities: ["fund-operations"],
    topics: ["source-lineage", "review-controls"],
    category: "Fund operations",
    title: "A distribution waterfall should explain itself tier by tier",
    description:
      "What an agent can prepare, what the LPA still governs, and why reviewable math matters more than a fast answer.",
  },
  {
    slug: "lp-reporting-data-boundaries",
    capabilities: ["investor-reporting"],
    topics: ["access-boundaries", "review-controls"],
    category: "Investor relations",
    title: "The investor answer is only correct inside the right boundary",
    description: "Fund, investor, document, and side-letter scope for AI-assisted LP reporting.",
  },
  {
    slug: "evidence-led-real-estate-diligence",
    capabilities: ["deal-diligence"],
    topics: ["source-lineage", "exceptions"],
    category: "Deal work",
    title: "Diligence is not done until the source survives the conclusion",
    description:
      "A practical evidence spine for VDR extraction, sponsor screening, conflicts, and committee materials.",
  },
  {
    slug: "reconciling-property-data-conflicts",
    capabilities: ["portfolio-intelligence"],
    topics: ["exceptions", "source-lineage"],
    category: "Portfolio intelligence",
    title: "When the model and property system disagree",
    description:
      "How to produce a point-in-time portfolio answer without averaging away the conflict.",
  },
  {
    slug: "ai-voice-agents-commercial-brokerage",
    capabilities: ["origination"],
    topics: ["handoff", "access-boundaries"],
    category: "Brokerage operations",
    title: "What a brokerage voice agent must hand back to the broker",
    description:
      "Qualification, consent, transcript, routing, and the record required after an inbound call.",
  },
  {
    slug: "keep-the-system-of-record",
    capabilities: [
      "deal-diligence",
      "fund-operations",
      "investor-reporting",
      "portfolio-intelligence",
      "origination",
      "listing-media",
    ],
    topics: ["review-controls", "integration"],
    category: "Operating model",
    title: "Keep the system of record. Automate the work above it.",
    description:
      "A safer deployment sequence for firms that cannot afford a replacement project disguised as an AI pilot.",
  },
  {
    slug: "managed-ai-workflow-cost-institutional-real-estate",
    capabilities: ["fund-operations", "investor-reporting", "portfolio-intelligence"],
    topics: ["workflow-selection", "integration", "review-controls"],
    category: "Operating model",
    title: "Price the finished work, not the model",
    description:
      "A buyer’s framework for comparing managed workflow scope, retained review effort, operating responsibility, and cost per accepted work product.",
  },
  {
    slug: "ai-commercial-leasing-approval-packages",
    capabilities: ["deal-diligence", "portfolio-intelligence"],
    topics: ["review-controls", "exceptions", "source-lineage"],
    category: "Deal work",
    title: "From leasing proposal to owner approval",
    description:
      "An owner-side framework for comparing proposal economics, capital requirements and business-plan exceptions before authorizing a lease.",
  },
  {
    slug: "managed-mcp-claude-on-prem-erp-private-access",
    lane: "connectors",
    service: "custom-mcp-servers",
    capabilities: [],
    topics: ["integration", "review-controls", "access-boundaries"],
    category: "AI connectors",
    title: "Public MCP endpoint, private ERP",
    description:
      "Evaluate how Claude can reach a managed MCP endpoint while your ERP stays private, with explicit network boundaries and operating responsibilities.",
  },
  {
    slug: "ai-real-estate-fund-capital-call-plan",
    capabilities: ["fund-operations", "portfolio-intelligence"],
    topics: ["review-controls", "exceptions", "source-lineage"],
    category: "Fund operations",
    title: "From property cash needs to a dated capital call",
    description:
      "A GP-side framework for turning property forecasts, capex commitments, debt events and borrowing availability into a reviewed capital-call recommendation.",
  },
  {
    slug: "outsource-claude-connector-without-integration-platform",
    lane: "connectors",
    service: "done-for-you-claude-connectors",
    capabilities: [],
    topics: ["workflow-selection", "integration", "review-controls"],
    category: "AI connectors",
    title: "Commission the connector, not a platform",
    description:
      "A buyer’s checklist for commissioning a narrowly scoped Claude connector with explicit hosting, maintenance, security, and handover responsibilities.",
  },
  {
    slug: "ai-lender-reporting-packages-commercial-property-portfolio",
    capabilities: ["fund-operations", "portfolio-intelligence"],
    topics: ["review-controls", "exceptions", "source-lineage"],
    category: "Fund operations",
    title: "Build the lender package, not another covenant summary",
    description:
      "A borrower-side framework for assembling lender-specific submissions, resolving missing attachments, approving release, and retaining delivery evidence.",
  },
  {
    slug: "one-mcp-server-claude-chatgpt",
    lane: "connectors",
    service: "connectors",
    capabilities: [],
    topics: ["integration", "review-controls", "access-boundaries"],
    category: "AI connectors",
    title: "Shared server, separate assistant acceptance",
    description:
      "How to commission reusable source-system integration without assuming Claude and ChatGPT have identical authentication, administration or user experience.",
  },
  {
    slug: "automate-side-letter-event-triggered-lp-notices",
    capabilities: ["fund-operations", "investor-reporting"],
    topics: ["review-controls", "exceptions", "source-lineage"],
    category: "Fund operations",
    title: "From fund event to completed LP notice",
    description:
      "A practical framework for matching fund events to approved side-letter obligations, assigning owners, reviewing notices, and documenting delivery.",
  },
  {
    slug: "mcp-maintenance-contract-erp-api-claude-changes",
    lane: "connectors",
    service: "done-for-you-claude-connectors",
    capabilities: [],
    topics: ["integration", "review-controls", "exceptions"],
    category: "AI connectors",
    title: "Who owns the connector when dependencies change?",
    description:
      "A buyer’s framework for defining compatibility repairs, incident commitments, upstream outage duties, and the boundary between maintenance and redevelopment.",
  },
  {
    slug: "ai-weekly-seller-reports-crexi-crm-tours",
    capabilities: ["origination"],
    topics: ["review-controls", "exceptions", "source-lineage"],
    category: "Brokerage operations",
    title: "From listing activity to the seller’s weekly update",
    description:
      "A reporting framework for reconciling Crexi activity, CRM notes, tours and buyer feedback into a seller update ready for broker review.",
  },
  {
    slug: "ai-agent-shared-authorization-audit-layer",
    lane: "custom-builds",
    service: "enterprise-ai-automation",
    capabilities: [],
    topics: ["integration", "review-controls", "exceptions"],
    category: "Custom AI agents",
    title: "Shared policy, local enforcement",
    description:
      "A buyer’s framework for sharing AI agent authorization and audit controls without replacing application-level permissions.",
  },
  {
    slug: "property-intelligence-platform-cre-investors",
    capabilities: ["portfolio-intelligence", "origination", "deal-diligence"],
    topics: ["workflow-selection", "review-controls", "source-lineage"],
    category: "Portfolio intelligence",
    title: "Test property intelligence against the investment mandate",
    description:
      "A decision-led framework for evaluating property intelligence coverage, geographic fit, data rights, and acceptable investment uses.",
  },
] as const;

export function articleLane(article: Pick<ResearchArticle, "lane">): ArticleLane {
  return article.lane ?? "real-estate";
}

export function getCapabilityArticles(capability: CapabilitySlug): readonly ResearchArticle[] {
  return researchArticles.filter((article) => article.capabilities.includes(capability));
}

export function getRelatedArticles(slug: string, limit = 3): readonly ResearchArticle[] {
  const current = researchArticles.find((article) => article.slug === slug);
  if (!current) return [];
  const lane = articleLane(current);
  // Related reading stays inside the article's lane.
  return researchArticles
    .filter((article) => article.slug !== slug && articleLane(article) === lane)
    .map((article) => ({
      article,
      score:
        (article.category === current.category ? 10 : 0) +
        article.capabilities.filter((capability) => current.capabilities.includes(capability))
          .length *
          2 +
        article.topics.filter((topic) => current.topics.includes(topic)).length,
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.article.slug.localeCompare(b.article.slug))
    .slice(0, Math.max(0, limit))
    .map(({ article }) => article);
}
