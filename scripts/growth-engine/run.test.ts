import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ContentCycleResult } from "./content/index";
import type { ContentLogEntry, Opportunity } from "./shared/contracts";
import { daily, weekly, type RunDeps, type Step } from "./run";

// Offline replay of 2026-12-21: the daily article failed the full gates (conversion proof test),
// its files stayed dirty, and the Monday weekly committed them with the report.
const DAY = "2026-12-21";
const SLUG = "ai-agent-shared-authorization-audit-layer";
const MDX = `content/blog/${SLUG}.mdx`;
const RESEARCH = "src/lib/institutional/research.ts";
const CTA = "src/lib/conversion/cta-experiments.json";
const LOG = "data/growth/content-log.json";
const OPPS = "data/growth/opportunities.json";
const opportunity = (status: Opportunity["status"]): string =>
  `${JSON.stringify(
    [
      {
        id: "research-custom-builds-auth",
        kind: "new-topic",
        path: null,
        queries: ["shared authorization audit layer"],
        evidence: "service=enterprise-ai-automation",
        score: 80,
        createdAt: `${DAY}T00:00:00.000Z`,
        status,
      },
    ],
    null,
    2,
  )}\n`;

let dir: string;
let root: string;
let origin: string;
let raised: { severity: string; component: string; message: string }[];

const g = (cwd: string, ...args: string[]): string =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const write = (rel: string, content: string): void => {
  mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFileSync(path.join(root, rel), content);
};
const read = (rel: string): string => readFileSync(path.join(root, rel), "utf8");
const exists = (rel: string): boolean => existsSync(path.join(root, rel));
/** Files changed by each commit pushed to origin/main after the seed commit, oldest first. */
const pushed = (): { subject: string; files: string[] }[] =>
  g(origin, "log", "--reverse", "--format=@%s", "--name-only", "main")
    .split("@")
    .filter(Boolean)
    .slice(1)
    .map((chunk) => {
      const [subject = "", ...files] = chunk.trim().split("\n").filter(Boolean);
      return { subject, files };
    });

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "growth-run-"));
  origin = path.join(dir, "origin.git");
  root = path.join(dir, "work");
  raised = [];
  execFileSync("git", ["init", "--bare", "-b", "main", origin]);
  execFileSync("git", ["init", "-b", "main", root]);
  write(RESEARCH, "export const researchArticles = [\n] as const;\n");
  write(CTA, '{ "experiments": [] }\n');
  write(LOG, "[]\n");
  write(OPPS, opportunity("open"));
  write("data/growth/performance.json", "{}\n");
  write(".source/server.ts", "// generated\n");
  g(root, "add", "-A");
  g(root, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "seed");
  g(root, "remote", "add", "origin", origin);
  g(root, "push", "-q", "origin", "main");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** What the daily content cycle did on Dec 21: one accepted article plus its registry entry. */
function acceptArticle(): ContentCycleResult {
  write(MDX, `---\ntitle: "Shared authorization audit layer"\n---\n\nBody.\n`);
  write(RESEARCH, `export const researchArticles = [\n  { slug: "${SLUG}" },\n] as const;\n`);
  const entry: ContentLogEntry = {
    at: `${DAY}T12:05:00.000Z`,
    action: "publish",
    slug: SLUG,
    path: `/blog/${SLUG}`,
    title: "Shared authorization audit layer",
    opportunityId: "research-custom-builds-auth",
    reasons: ["new article"],
    sourcesChecked: 3,
    costUsd: 0,
  };
  write(LOG, `${JSON.stringify([entry], null, 2)}\n`);
  write(OPPS, opportunity("done"));
  return {
    changedFiles: [MDX, RESEARCH, LOG, OPPS],
    publishedPaths: [`/blog/${SLUG}`],
    refreshedPaths: [],
    log: [entry],
  };
}

type Options = {
  publish?: boolean;
  gatesPass?: boolean;
  content?: () => ContentCycleResult;
  promoteCta?: boolean;
};
function deps(options: Options = {}): RunDeps & { gateTrees: string[][] } {
  const gateTrees: string[][] = [];
  return {
    root,
    publish: options.publish ?? true,
    gateTrees,
    async measure(r) {
      write("data/growth/performance.json", `{ "generatedAt": "${Math.random()}" }\n`);
      write(`data/growth/history/${DAY}.json`, "{}\n");
      // Measurement re-ranks opportunities, rewriting the file whatever it held before.
      const opps = JSON.parse(readFileSync(path.join(r, OPPS), "utf8")) as Opportunity[];
      write(
        OPPS,
        `${JSON.stringify(
          opps.map((o) => ({ ...o, score: o.score + 1 })),
          null,
          2,
        )}\n`,
      );
      return { gsc: "missing-credentials" };
    },
    async content() {
      return (
        options.content?.() ?? { changedFiles: [], publishedPaths: [], refreshedPaths: [], log: [] }
      );
    },
    async gates(r, steps: Step[]) {
      gateTrees.push(
        execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], {
          cwd: r,
          encoding: "utf8",
        })
          .split("\n")
          .filter(Boolean)
          .map((line) => line.slice(3)),
      );
      write(".source/server.ts", `// regenerated ${gateTrees.length}\n`);
      if (options.gatesPass ?? true) {
        steps.push({ name: "build", ok: true, detail: "passed" });
        return true;
      }
      steps.push({
        name: "tests",
        ok: false,
        detail:
          "FAIL src/lib/conversion/workflow-proof.test.ts > every registered article has proof",
      });
      return false;
    },
    async promote() {
      if (!options.promoteCta) return { changedFiles: [] };
      write(CTA, '{ "experiments": [{ "id": "hero", "winner": "b" }] }\n');
      return { changedFiles: [CTA] };
    },
    async report() {
      write(`data/growth/reports/${DAY}.md`, "# Weekly report\n");
      return { markdownPath: `data/growth/reports/${DAY}.md`, emailed: false };
    },
    async raise(input) {
      raised.push(input);
      write("data/growth/exceptions.json", `${JSON.stringify(raised, null, 2)}\n`);
      return input;
    },
    waitForLive: async () => true,
    indexNow: async () => {
      write("data/indexnow/submitted-urls.json", `["https://prestyj.com/blog/${SLUG}"]\n`);
    },
  };
}

const WEEKLY_OWN =
  /^(data\/growth\/(performance\.json|history\/|cta-stats\.json|opportunities\.json|exceptions\.json|reports\/)|src\/lib\/conversion\/cta-experiments\.json$)/;

describe("daily → Monday weekly sequence (2026-12-21 replay)", () => {
  it("quarantines the gate-failing article and the weekly commits a clean report", async () => {
    const dailySteps = await daily(false, deps({ gatesPass: false, content: acceptArticle }));
    expect(dailySteps.find((s) => s.name === "tests")?.ok).toBe(false);
    expect(dailySteps.find((s) => s.name === "quarantine")?.ok).toBe(true);
    expect(raised.map((r) => r.component)).toContain("run.gates");

    // Candidate removed from the site; registry restored to main.
    expect(exists(MDX)).toBe(false);
    expect(read(RESEARCH)).toBe(g(root, "show", `HEAD:${RESEARCH}`) + "\n");
    // Evidence kept, never marked published.
    const q = `data/growth/quarantine/${DAY}-${SLUG}`;
    expect(JSON.parse(read(`${q}/record.json`))).toMatchObject({
      published: false,
      stage: "pre-publish-gates",
    });
    expect(read(`${q}/content__blog__${SLUG}.mdx.txt`)).toContain("Shared authorization");
    expect(read(`${q}/src__lib__institutional__research.ts.patch.txt`)).toContain(
      `+  { slug: "${SLUG}" },`,
    );
    const log = JSON.parse(read(LOG)) as ContentLogEntry[];
    expect(log.map((e) => e.action)).toEqual(["reject"]);
    expect(log[0]?.reasons[0]).toContain("quarantined, not published");
    expect((JSON.parse(read(OPPS)) as Opportunity[])[0]?.status).toBe("rejected");

    // Monday weekly in the same checkout.
    const weeklySteps = await weekly(false, deps());
    expect(weeklySteps.every((s) => s.ok)).toBe(true);

    const commits = pushed();
    const allFiles = commits.flatMap((c) => c.files);
    expect(allFiles).not.toContain(MDX);
    expect(allFiles).not.toContain(RESEARCH);
    expect(allFiles.some((f) => f.startsWith("content/blog/"))).toBe(false);
    expect(commits[0]?.subject).toMatch(/^growth: quarantine/);
    expect(commits[0]?.files.every((f) => f.startsWith("data/growth/"))).toBe(true);
    const report = commits.find((c) => c.subject === "growth: weekly report and CTA results");
    expect(report?.files).toContain(`data/growth/reports/${DAY}.md`);
    expect(report?.files.every((f) => WEEKLY_OWN.test(f))).toBe(true);
    expect(
      g(root, "status", "--porcelain")
        .split("\n")
        .filter((l) => l && !l.includes(".source/")),
    ).toEqual([]);
  });

  it("weekly never commits leftovers from an earlier run, including a dirty index", async () => {
    // The tree an unpatched daily left behind, plus an unrelated staged edit.
    acceptArticle();
    write("content/blog/owner-draft.mdx", "owner work in progress\n");
    g(root, "add", "content/blog/owner-draft.mdx");

    const steps = await weekly(false, deps());
    expect(steps.find((s) => s.name === "weekly-isolation")?.detail).toContain(OPPS);

    const [commit, ...rest] = pushed();
    expect(rest).toEqual([]);
    expect(commit?.files.sort()).toEqual(
      [
        "data/growth/performance.json",
        `data/growth/history/${DAY}.json`,
        `data/growth/reports/${DAY}.md`,
      ].sort(),
    );
    // Leftovers are preserved exactly as they were, staged edit still staged.
    expect(exists(MDX)).toBe(true);
    expect(read(RESEARCH)).toContain(SLUG);
    expect(g(root, "diff", "--cached", "--name-only")).toBe("content/blog/owner-draft.mdx");
  });

  it("refuses a CTA promotion when the tree holds changes it did not make", async () => {
    acceptArticle();
    const d = deps({ promoteCta: true });
    const steps = await weekly(false, d);
    expect(steps.find((s) => s.name === "cta-isolation")?.ok).toBe(false);
    expect(d.gateTrees).toEqual([]);
    expect(pushed()).toEqual([]);
    expect(raised.some((r) => r.message.includes("CTA promotion not published"))).toBe(true);
  });

  it("gates a CTA promotion on exactly its own change, then commits it with the report", async () => {
    const d = deps({ promoteCta: true });
    await weekly(false, d);
    expect(d.gateTrees).toHaveLength(1);
    expect(d.gateTrees[0]?.every((f) => WEEKLY_OWN.test(f))).toBe(true);
    expect(d.gateTrees[0]).toContain(CTA);
    const [commit] = pushed();
    expect(commit?.files).toContain(CTA);
    expect(commit?.files.every((f) => WEEKLY_OWN.test(f))).toBe(true);
  });

  it("does not push a CTA promotion that fails the full gates", async () => {
    const steps = await weekly(false, deps({ promoteCta: true, gatesPass: false }));
    expect(steps.find((s) => s.name === "tests")?.ok).toBe(false);
    expect(pushed()).toEqual([]);
  });

  it("daily refuses to publish from a dirty index", async () => {
    write("src/app/unrelated.ts", "export {};\n");
    g(root, "add", "src/app/unrelated.ts");
    await expect(daily(false, deps({ content: acceptArticle }))).rejects.toThrow(/not clean/);
    expect(exists(MDX)).toBe(false);
    expect(pushed()).toEqual([]);
  });

  it("publishes a valid daily item exactly once across daily, weekly and the next daily", async () => {
    const d = deps({ content: acceptArticle });
    const steps = await daily(false, d);
    expect(steps.filter((s) => s.name === "push").every((s) => s.ok)).toBe(true);
    expect(d.gateTrees[0]?.sort()).toEqual(
      [
        MDX,
        RESEARCH,
        LOG,
        OPPS,
        "data/growth/performance.json",
        `data/growth/history/${DAY}.json`,
      ].sort(),
    );
    await weekly(false, deps());
    await daily(false, deps());

    const touching = pushed().filter((c) => c.files.includes(MDX));
    expect(touching.map((c) => c.subject)).toEqual([`growth: publish /blog/${SLUG}`]);
    expect(pushed().find((c) => c.subject === "growth: update IndexNow snapshot")?.files).toEqual([
      "data/indexnow/submitted-urls.json",
    ]);
    const log = JSON.parse(read(LOG)) as ContentLogEntry[];
    expect(log.filter((e) => e.action === "publish")).toHaveLength(1);
  });

  it("local runs without GROWTH_PUBLISH quarantine but never commit, and keep earlier edits", async () => {
    write("src/app/unrelated.ts", "export const mine = 1;\n");
    await daily(false, deps({ publish: false, gatesPass: false, content: acceptArticle }));
    expect(exists(MDX)).toBe(false);
    expect(read("src/app/unrelated.ts")).toBe("export const mine = 1;\n");
    expect(pushed()).toEqual([]);
    expect(g(root, "log", "--oneline").split("\n")).toHaveLength(1);
  });
});
