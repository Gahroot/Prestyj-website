import { describe, expect, it } from "vitest";

import {
  getArticleProof,
  getWorkflowProof,
  primaryCapability,
  proofStageLabel,
} from "@/lib/conversion/workflow-proof";
import { referenceBuildStage, referenceBuilds } from "@/lib/connectors/reference-builds";
import { articleLane, researchArticles } from "@/lib/institutional/research";

describe("getWorkflowProof", () => {
  it("returns 1-3 stage-labeled items for every registered article", () => {
    for (const article of researchArticles) {
      const items = getArticleProof(article, 3);
      expect(items.length, article.slug).toBeGreaterThanOrEqual(1);
      expect(items.length).toBeLessThanOrEqual(3);
      expect(primaryCapability(article)).toBe(article.capabilities[0]);
      for (const item of items) expect(proofStageLabel(item.stage).trim()).not.toBe("");
      if (articleLane(article) === "real-estate") {
        expect(items).toEqual(getWorkflowProof(article.capabilities, 3));
      } else {
        expect(article.capabilities).toEqual([]);
        for (const item of items) {
          expect(item.stage).toBe(referenceBuildStage);
          expect(item.href).toBe(`/${article.service}`);
          expect(referenceBuilds).toContainEqual(
            expect.objectContaining({ name: item.title, summary: item.summary }),
          );
        }
      }
    }
  });

  it("uses isolated deployment evidence for private ERP access, not a fund outcome", () => {
    const article = researchArticles.find(
      (entry) => entry.slug === "managed-mcp-claude-on-prem-erp-private-access",
    )!;
    expect(getArticleProof(article, 1)[0]).toMatchObject({
      title: "Multi-tenant MCP for isolated customer deployments",
      stage: referenceBuildStage,
    });
    expect(getWorkflowProof([])).toEqual([]);
    expect(getArticleProof({ ...article, service: "unknown" })).toEqual([]);
  });

  it("labels synthetic samples as fixtures, never as results", () => {
    const fixtures = getWorkflowProof(["fund-operations"], 3).filter((i) =>
      i.key.startsWith("sample:"),
    );
    expect(fixtures.length).toBeGreaterThan(0);
    for (const item of fixtures) {
      expect(item.stage).toBe("Fixture");
      expect(proofStageLabel(item.stage)).toMatch(/fixture/i);
      expect(item.summary).toMatch(/not customer data/);
    }
  });

  it("falls back to a labeled fixture when a workflow has no publishable record", () => {
    const [item] = getWorkflowProof(["deal-diligence"], 1);
    expect(item?.stage).toBe("Fixture");
  });
});
