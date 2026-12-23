import { capabilities, type CapabilitySlug } from "@/lib/institutional/capabilities";
import { proofRecords, type ProofStage } from "@/lib/institutional/proof";
import { getBookableService } from "@/lib/attribution/services";
import { referenceBuildStage, referenceBuilds } from "@/lib/connectors/reference-builds";
import { customBuilds } from "@/lib/custom-builds/services";
import { articleLane, type ResearchArticle } from "@/lib/institutional/research";
import { workSamples } from "@/lib/institutional/work-samples";

/** Fixture = synthetic example, never a customer result. Others are proof.ts stages. */
export type ProofItemStage = ProofStage | "Fixture" | typeof referenceBuildStage;

export type ProofItem = {
  key: string;
  stage: ProofItemStage;
  title: string;
  summary: string;
  href?: string;
};

/** Which anonymized proof record best evidences each workflow. */
const PROOF_RECORD_BY_CAPABILITY: Record<CapabilitySlug, string> = {
  "deal-diligence": "Diligence and client platform",
  "fund-operations": "Fund administration platform",
  "investor-reporting": "Fund administration platform",
  "portfolio-intelligence": "Property data federation",
  origination: "Voice and SMS origination",
  "listing-media": "Creative and ads operations",
};

export function primaryCapability(article: Pick<ResearchArticle, "capabilities">) {
  return article.capabilities[0];
}

export function workflowLabel(slug: CapabilitySlug): string {
  return capabilities.find((capability) => capability.slug === slug)?.navLabel ?? "workflow";
}

// Connector CTAs point to service pages with first-party builds, not real-estate outcomes.
const CONNECTOR_BUILD_BY_SERVICE: Record<string, string> = {
  "custom-mcp-servers": "Multi-tenant MCP for isolated customer deployments",
  "done-for-you-claude-connectors": "Portfolio data connector for an investment firm",
  connectors: "Connect-once business memory over MCP",
};

// Custom-build CTAs use the lead build their own service page already cites as proof.
function serviceBuildName(slug: string): string | undefined {
  return CONNECTOR_BUILD_BY_SERVICE[slug] ?? customBuilds.find((b) => b.slug === slug)?.proof[0];
}

export function getArticleProof(article: ResearchArticle, limit = 3): readonly ProofItem[] {
  if (articleLane(article) === "real-estate") return getWorkflowProof(article.capabilities, limit);
  return limit < 1 ? [] : getServiceProof(article.lane, article.service);
}

/** Documented build proof for a service-lane page; empty when the service has none. */
export function getServiceProof(lane: unknown, serviceSlug: unknown): readonly ProofItem[] {
  const service = getBookableService(serviceSlug);
  if (!service || service.lane !== lane) return [];
  const build = referenceBuilds.find((item) => item.name === serviceBuildName(service.slug));
  if (!build) return [];
  return [
    {
      key: `build:${build.name}`,
      stage: referenceBuildStage,
      title: build.name,
      summary: build.summary,
      href: `/${service.slug}`,
    },
  ];
}

// Records first, then fixtures. Empty capabilities have no workflow proof.
export function getWorkflowProof(caps: readonly CapabilitySlug[], limit = 3): readonly ProofItem[] {
  const items: ProofItem[] = [];
  const seen = new Set<string>();
  const push = (item: ProofItem) => {
    if (seen.has(item.key) || items.length >= limit) return;
    seen.add(item.key);
    items.push(item);
  };
  for (const cap of caps) {
    const record = proofRecords.find((entry) => entry.name === PROOF_RECORD_BY_CAPABILITY[cap]);
    if (record) {
      push({
        key: `record:${record.name}`,
        stage: record.stage,
        title: record.name,
        summary: record.delivered,
        href: "/results",
      });
    }
  }
  for (const cap of caps) {
    const sample = workSamples.find((entry) => entry.href === `/capabilities/${cap}`);
    if (sample) {
      push({
        key: `sample:${sample.id}`,
        stage: "Fixture",
        title: `${sample.label}: ${sample.title}`,
        summary: `Synthetic example, not customer data. ${sample.note}`,
        href: sample.href,
      });
    }
  }
  return items;
}

export function proofStageLabel(stage: ProofItemStage): string {
  return stage === "Fixture" ? "Fixture · synthetic example" : stage;
}
