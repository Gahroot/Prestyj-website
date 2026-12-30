/**
 * MCP servers Prestyj has built, described from the inspected source repositories.
 * Client names are withheld. These describe engineering, not published business results.
 */
export type ReferenceBuild = {
  name: string;
  systems: readonly string[];
  summary: string;
  details: readonly string[];
};

export const referenceBuildStage = "Built and tested by Prestyj. Client names withheld.";

export const referenceBuilds: readonly ReferenceBuild[] = [
  {
    name: "Governed context server for a research platform",
    systems: ["Versioned context API", "Webhooks"],
    summary:
      "A stdio MCP server with 24 workflow-specific tools that never sees a database URL or tenant ID.",
    details: [
      "The API key resolves the tenant; caller-supplied tenant or access fields are rejected before execution",
      "Every tool enforces a scope plus result, time, output-token, and cost ceilings",
      "Read-only by default; writes need a separate switch, explicit confirmation, and an idempotency key",
      "A tool-selection benchmark checks that the model picks the right tool for each question",
    ],
  },
  {
    name: "Multi-tenant MCP for isolated customer deployments",
    systems: ["Per-customer deployment", "Per-customer database"],
    summary:
      "One codebase deployed separately for each customer, with an MCP endpoint whose tool catalog comes from that customer's configuration.",
    details: [
      "OAuth token introspection with a dedicated read scope",
      "Per-token rate limits and bounded request sizes",
      "No customer data or secrets in the shared code or deployment packs",
    ],
  },
];
