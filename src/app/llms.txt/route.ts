import { examplePath, examples } from "@/lib/examples";
import { connectorGuidePath, connectorGuides } from "@/lib/connectors/guides";
import { connectorServicePath, connectorServices } from "@/lib/connectors/services";
import { connectorSystemPath, connectorSystems } from "@/lib/connectors/systems";
import { audiences } from "@/lib/institutional/audiences";
import { capabilities } from "@/lib/institutional/capabilities";
import { proofRecords } from "@/lib/institutional/proof";
import { researchArticles } from "@/lib/institutional/research";
import { siteConfig } from "@/lib/site-config";
import { customBuilds } from "@/lib/custom-builds/services";

export const dynamic = "force-static";

export function GET(): Response {
  const lines = [
    "# Prestyj",
    "",
    siteConfig.description,
    "",
    "## Audience",
    ...audiences.map(
      (audience) => `- ${audience.navLabel}: ${siteConfig.url}/for/${audience.slug}`,
    ),
    "",
    "## Sample answers (fictional)",
    ...examples.map(
      (example) =>
        `- ${example.question} ${example.verdict} ${siteConfig.url}${examplePath(example.slug)}`,
    ),
    "",
    "## Real estate capabilities",
    ...capabilities.map(
      (capability) =>
        `- ${capability.navLabel}: ${capability.description} ${siteConfig.url}/capabilities/${capability.slug}`,
    ),
    "",
    "## Custom AI connectors for any business",
    "Prestyj also builds, hosts, and maintains custom Claude connectors, custom MCP servers, and custom ChatGPT plugins for businesses in any industry.",
    `- Overview: ${siteConfig.url}/connectors`,
    ...connectorServices.map(
      (service) =>
        `- ${service.navLabel}: ${service.metaDescription} ${siteConfig.url}${connectorServicePath(service.slug)}`,
    ),
    ...connectorSystems.map(
      (system) =>
        `- ${system.name} connector: ${system.metaDescription} ${siteConfig.url}${connectorSystemPath(system.slug)}`,
    ),
    ...connectorGuides.map(
      (guide) => `- Guide: ${guide.title}: ${siteConfig.url}${connectorGuidePath(guide.slug)}`,
    ),
    "",
    "## Custom AI builds",
    "Prestyj builds and operates custom AI agents and software for businesses, scoped per workflow with least-privilege access, review gates, and audit logs.",
    ...customBuilds.map(
      (build) => `- ${build.metaTitle}: ${siteConfig.url}/${build.slug} (${build.metaDescription})`,
    ),
    "",
    "## Work",
    ...proofRecords.map((record) => `- [${record.stage}] ${record.name}: ${record.delivered}`),
    "",
    "## Research",
    ...researchArticles.map(
      (article) =>
        `- ${article.title}: ${article.description} ${siteConfig.url}/blog/${article.slug}`,
    ),
    "",
    "## Canonical pages",
    `- Platform: ${siteConfig.url}/platform`,
    `- Work: ${siteConfig.url}/results`,
    `- Engagements: ${siteConfig.url}/pricing`,
    `- FAQ: ${siteConfig.url}/faq`,
    `- About: ${siteConfig.url}/about`,
    `- Research: ${siteConfig.url}/research`,
    `- Bring us a question (book a call): ${siteConfig.url}/book-demo`,
    "",
    "## Claim boundaries",
    "- Vendor names describe potential source systems, not partnerships or prebuilt connectors.",
    "- Proof records are anonymized and labeled by actual stage.",
    "- Reference architecture is not represented as live or in production.",
    "- Prestyj does not provide legal, tax, accounting, or investment advice.",
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
