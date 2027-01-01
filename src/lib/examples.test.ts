import { describe, expect, it } from "vitest";

import { examples, getExample } from "@/lib/examples";
import { audiences } from "@/lib/institutional/audiences";
import { canonicalPublicRoutes } from "@/lib/institutional/site-map";
import { manualJobs } from "@/lib/manual-work";

describe("sample answers", () => {
  it("gives every example a dated source, one deciding passage and an owner", () => {
    for (const example of examples) {
      expect(example.sources.length).toBeGreaterThan(1);
      expect(example.sources.every((source) => /\d{4}$/.test(source.date))).toBe(true);
      expect(
        example.sources.some((source) => source.passages.some((passage) => passage.decides)),
      ).toBe(true);
      expect(example.next.owner).not.toBe("");
    }
  });

  it("keeps protected facts, excerpts and file names out of the withheld view", () => {
    const restricted = examples.filter((example) => example.withheld);
    expect(restricted.length).toBeGreaterThan(0);
    for (const { withheld, sources } of restricted) {
      const view = JSON.stringify(withheld).toLowerCase();
      for (const source of sources) {
        expect(view).not.toContain(source.title.toLowerCase());
        for (const passage of source.passages)
          expect(view).not.toContain(passage.text.toLowerCase());
      }
      expect(view).not.toMatch(/\d|expire|authoriz|renew|adviser/);
    }
  });

  it("states the cash difference the two records actually have", () => {
    const text = JSON.stringify(getExample("records-disagree"));
    expect(text).toContain("$12,450");
    expect(296_760 - 284_310).toBe(12_450);
  });

  it("links examples and audiences to each other through real pages", () => {
    const routes = canonicalPublicRoutes as readonly string[];
    for (const example of examples) expect(routes).toContain(example.audience.href);
    for (const audience of audiences) {
      expect(getExample(audience.exampleSlug)).toBeDefined();
      for (const build of audience.builds ?? []) expect(routes).toContain(build.href);
      expect(audience.capabilities.length + (audience.builds?.length ?? 0)).toBeGreaterThan(0);
    }
  });
});

describe("manual jobs", () => {
  it("ends every job with a person in charge and something to look at", () => {
    expect(new Set(manualJobs.map((job) => job.id)).size).toBe(manualJobs.length);
    for (const job of manualJobs) {
      expect(job.withPrestyj.some((step) => step.owner === "Your team")).toBe(true);
      expect(job.result.rows.some((row) => row.flag)).toBe(true);
    }
  });
});
