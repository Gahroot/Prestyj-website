import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { raiseException } from "../shared/alert";
import {
  CONTENT_LOG_FILE,
  OPPORTUNITIES_FILE,
  type ContentLogEntry,
  type Opportunity,
} from "../shared/contracts";
import { loadContentConfig, type ContentConfig } from "./config";
import { defaultFetcher, factCheck, type Fetcher } from "./factcheck";
import {
  commandRepoGates,
  originalityGate,
  runContentGates,
  type GateResult,
  type RepoGates,
} from "./gates";
import {
  BudgetExceededError,
  LlmAuthError,
  MeteredLlm,
  createAnthropicLlm,
  type ContentLlm,
} from "./llm";
import { createCodexLlm, defaultSessionFile, fileSessionStore, withFallback } from "./codex";
import { findOverlap, readArticleFingerprints } from "./dedupe";
import { quarantineCandidate } from "../shared/quarantine";
import {
  FileTransaction,
  registerArticle,
  registryEntrySource,
  syncLedgerRevision,
  writeArticle,
} from "./register";
import { dueLanes, mergeOpportunities, researchTopics, seedFromPrompts } from "./research-queue";
import {
  BOOKABLE_SERVICES,
  laneOfOpportunity,
  orderByLaneRotation,
  recentPublishLanes,
  resolveService,
  serviceHint,
  serviceProofGap,
  wireServiceLinks,
  LANE_PROFILES,
  type Lane,
} from "./lanes";
import {
  CAPABILITY_SLUGS,
  TOPIC_VALUES,
  allowedInternalPaths,
  articleFile,
  ledgerSlugs,
  readArticle,
  readRegistry,
} from "./site";
import {
  appendContentLog,
  capUsage,
  readContentLog,
  readOpportunities,
  writeOpportunities,
} from "./store";
import { renderMdx, writeNewArticle, writeRefresh, type Draft } from "./write";

export type { ContentLogEntry } from "../shared/contracts";

export type ContentCycleResult = {
  changedFiles: string[];
  publishedPaths: string[];
  refreshedPaths: string[];
  log: ContentLogEntry[];
};

export type ContentCycleDeps = {
  llm?: ContentLlm;
  fetcher?: Fetcher;
  repoGates?: RepoGates;
  config?: ContentConfig;
  raise?: typeof raiseException;
  /** Streams progress lines (gate results etc.). */
  onProgress?: (line: string) => void;
};

type ItemOutcome = {
  entry: ContentLogEntry;
  files: string[];
  status: Opportunity["status"];
  gates: GateResult[];
};

const EMPTY: ContentCycleResult = {
  changedFiles: [],
  publishedPaths: [],
  refreshedPaths: [],
  log: [],
};

export async function runContentCycle(
  opts: { root: string; dryRun: boolean; now?: Date },
  deps: ContentCycleDeps = {},
): Promise<ContentCycleResult> {
  const root = path.resolve(opts.root);
  const now = opts.now ?? new Date();
  const raise = dryRunAware(deps.raise ?? raiseException, opts.dryRun);
  const progress = deps.onProgress ?? (() => undefined);
  const critical = (component: string, message: string) =>
    raise({ severity: "critical", component, message }, root);

  let config: ContentConfig;
  try {
    config = deps.config ?? loadContentConfig();
  } catch (error) {
    await critical("content.config", `config.yml invalid: ${errorText(error)}`);
    return EMPTY;
  }
  const inner = deps.llm ?? (await buildLlm(config, critical, opts.dryRun));
  if (!inner) return EMPTY;
  const llm = new MeteredLlm(inner, config);
  const log: ContentLogEntry[] = [];
  const at = now.toISOString();
  const skip = (title: string, reasons: string[], opportunityId: string | null = null): void => {
    log.push({
      at,
      action: "skip",
      slug: "-",
      path: null,
      title,
      opportunityId,
      reasons,
      sourcesChecked: 0,
      costUsd: 0,
    });
  };

  // 1. RESEARCH
  let opportunities = mergeOpportunities(
    readOpportunities(root),
    seedFromPrompts(root, config, now),
  );
  for (const lane of dueLanes(opportunities, config, now)) {
    try {
      const research = await researchTopics(root, llm, config, now, lane);
      opportunities = mergeOpportunities(opportunities, research.items);
      progress(
        `research (${lane}): ${research.items.length} items ($${research.costUsd.toFixed(3)})`,
      );
    } catch (error) {
      if (error instanceof LlmAuthError) {
        await critical("content.llm", error.message);
        return EMPTY;
      }
      if (error instanceof BudgetExceededError) {
        skip(`research (${lane})`, [error.message]);
        break;
      }
      await raise(
        { severity: "warning", component: "content.research", message: errorText(error) },
        root,
      );
      skip(`research (${lane})`, [`research failed: ${errorText(error)}`]);
    }
  }

  // 2. PICK
  const contentLog = readContentLog(root);
  const usage = capUsage(contentLog, now);
  const registry = readRegistry(root);
  const recentLanes = recentPublishLanes(
    contentLog,
    new Map(registry.map((entry) => [entry.slug, entry.lane])),
    now,
  );
  const registered = new Set(registry.map((entry) => entry.slug));
  const open = opportunities
    .filter((item) => item.status === "open")
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const picks: Opportunity[] = [];
  const newRoom = Math.min(config.caps.maxNewPerRun, config.caps.maxNewPerWeek - usage.newThisWeek);
  const refreshRoom = Math.min(
    config.caps.maxRefreshPerRun,
    config.caps.maxRefreshPerWeek - usage.refreshThisWeek,
  );
  const statuses = new Map<string, Opportunity["status"]>();
  if (newRoom > 0) {
    // Skip candidates that certainly duplicate a live or ledger-reserved article before
    // any money is spent writing them.
    const fingerprints = [
      ...readArticleFingerprints(root),
      ...ledgerSlugs(root).map((item) => ({
        slug: item.slug,
        title: item.topic,
        text: item.topic,
      })),
    ];
    let ineligible = 0;
    const reject = (item: Opportunity, reason: string): void => {
      progress(`skip ${item.id}: ${reason}`);
      skip(item.queries[0] ?? item.id, [reason], item.id);
      statuses.set(item.id, "rejected");
      ineligible++;
    };
    // A service without documented proof is dropped before any spend and before lane rotation,
    // so the next eligible candidate takes its place.
    const eligible = open.filter((candidate) => {
      if (candidate.kind !== "new-topic") return false;
      const lane = laneOfOpportunity(candidate);
      const gap = serviceProofGap(lane, resolveService(lane, serviceHint(candidate)));
      if (gap) reject(candidate, `${gap}; skipped before writing`);
      return !gap;
    });
    // Lane rotation: real estate keeps at least half the weekly slots.
    const newTopics = orderByLaneRotation(eligible, recentLanes, config.caps.maxNewPerWeek);
    for (const item of newTopics) {
      if (picks.length >= newRoom) break;
      const overlap = findOverlap(item.queries[0] ?? "", fingerprints);
      if (!overlap) {
        picks.push(item);
        continue;
      }
      reject(
        item,
        `duplicates /blog/${overlap.slug} (${overlap.reason}); candidate for a refresh of that article instead`,
      );
    }
    if (picks.length === 0) {
      // Fail closed: nothing is written when no candidate is eligible.
      skip("new article", [
        `no eligible new-topic candidate (${ineligible} skipped as ineligible); nothing written`,
      ]);
      if (ineligible > 0)
        await raise(
          {
            severity: "warning",
            component: "content.pick",
            message: `All ${ineligible} new-topic candidates were ineligible (duplicate or no documented proof); no article written.`,
          },
          root,
        );
    }
  } else
    skip("new article", [
      `cap reached: ${usage.newThisWeek}/${config.caps.maxNewPerWeek} new in 7 days`,
    ]);
  if (refreshRoom > 0)
    picks.push(
      ...open
        .filter(
          (item) =>
            item.kind.startsWith("refresh-") && registered.has(slugFromPath(item.path) ?? ""),
        )
        .slice(0, refreshRoom),
    );
  else
    skip("refresh", [
      `cap reached: ${usage.refreshThisWeek}/${config.caps.maxRefreshPerWeek} refreshes in 7 days`,
    ]);

  // 3–6. WRITE / FACT-CHECK / GATES / REGISTER, one item at a time with full rollback.
  const changed = new Set<string>();
  const publishedPaths: string[] = [];
  const refreshedPaths: string[] = [];
  for (const opportunity of picks) {
    const before = llm.spentUsd;
    let outcome: ItemOutcome;
    try {
      outcome = await processItem(opportunity, {
        root,
        now,
        config,
        llm,
        deps,
        dryRun: opts.dryRun,
      });
    } catch (error) {
      if (error instanceof LlmAuthError) {
        await critical("content.llm", error.message);
        break;
      }
      if (error instanceof BudgetExceededError) {
        skip(opportunity.queries[0] ?? opportunity.id, [error.message], opportunity.id);
        break;
      }
      await raise(
        { severity: "warning", component: "content.item", message: errorText(error) },
        root,
      );
      outcome = {
        entry: {
          at,
          action: "reject",
          slug: slugFromPath(opportunity.path) ?? "-",
          path: opportunity.path,
          title: opportunity.queries[0] ?? opportunity.id,
          opportunityId: opportunity.id,
          reasons: [`item failed: ${errorText(error)}`],
          sourcesChecked: 0,
          costUsd: 0,
        },
        files: [],
        status: "rejected",
        gates: [],
      };
    }
    outcome.entry.costUsd = round(llm.spentUsd - before);
    for (const gate of outcome.gates)
      progress(
        `gate ${gate.name}: ${gate.passed ? "PASS" : "FAIL"}${gate.details.length ? ` — ${gate.details.join("; ")}` : ""}`,
      );
    progress(
      `${outcome.entry.action} ${outcome.entry.slug} ($${outcome.entry.costUsd.toFixed(3)})`,
    );
    log.push(outcome.entry);
    statuses.set(opportunity.id, outcome.status);
    if (!opts.dryRun) {
      outcome.files.forEach((file) => changed.add(path.relative(root, file)));
      if (outcome.entry.action === "publish" && outcome.entry.path)
        publishedPaths.push(outcome.entry.path);
      if (outcome.entry.action === "refresh" && outcome.entry.path)
        refreshedPaths.push(outcome.entry.path);
    }
  }

  // 7. LOG + opportunity statuses
  if (opts.dryRun) {
    log.forEach((entry) => (entry.reasons = ["[dry-run, nothing kept]", ...entry.reasons]));
    return { changedFiles: [], publishedPaths: [], refreshedPaths: [], log };
  }
  writeOpportunities(
    root,
    opportunities.map((item) => ({ ...item, status: statuses.get(item.id) ?? item.status })),
  );
  appendContentLog(root, log);
  changed.add(OPPORTUNITIES_FILE);
  changed.add(CONTENT_LOG_FILE);
  return { changedFiles: [...changed].sort(), publishedPaths, refreshedPaths, log };
}

async function processItem(
  opportunity: Opportunity,
  ctx: {
    root: string;
    now: Date;
    config: ContentConfig;
    llm: MeteredLlm;
    deps: ContentCycleDeps;
    dryRun: boolean;
  },
): Promise<ItemOutcome> {
  const { root, config, llm, deps } = ctx;
  const today = ctx.now.toISOString().slice(0, 10);
  const registry = readRegistry(root);
  const allowed = allowedInternalPaths(root);
  const isNew = opportunity.kind === "new-topic";
  const refreshSlug = slugFromPath(opportunity.path);
  const lane: Lane = isNew
    ? laneOfOpportunity(opportunity)
    : (registry.find((entry) => entry.slug === refreshSlug)?.lane ?? "real-estate");
  const writeCtx = { llm, config, registry, allowed: [...allowed].sort(), lane, root };
  const previous = !isNew && refreshSlug ? readArticle(root, refreshSlug) : null;
  if (!isNew && (!refreshSlug || !previous))
    throw new Error(`refresh target missing: ${opportunity.path}`);

  const draft: Draft = isNew
    ? await writeNewArticle(opportunity, writeCtx)
    : await writeRefresh(
        opportunity,
        refreshSlug ?? "",
        previous ?? { metadata: {}, body: "" },
        writeCtx,
      );
  // Lane is the engine's decision, never the writer's; service lanes get a fixed category,
  // a resolved service page, and a deterministic /book-demo?service=<slug> CTA.
  const service = resolveService(lane, draft.meta.service ?? serviceHint(opportunity));
  const meta = {
    ...draft.meta,
    lane,
    service: service ?? undefined,
    category: LANE_PROFILES[lane].category ?? draft.meta.category,
    capabilities: lane === "real-estate" ? draft.meta.capabilities : [],
  };
  if (service) {
    const label = BOOKABLE_SERVICES.find((s) => s.slug === service)?.label ?? service;
    draft.body = wireServiceLinks(draft.body, service, label);
  }
  // Optional local debugging aid; point it outside the repo (e.g. /tmp/prestyj-content).
  const debugDir = process.env.CONTENT_DEBUG_DIR;
  if (debugDir) {
    mkdirSync(debugDir, { recursive: true });
    writeFileSync(
      path.join(debugDir, `${meta.slug}.draft.md`),
      `${JSON.stringify(meta, null, 2)}\n\n${draft.body}`,
    );
  }
  const publicPath = `/blog/${meta.slug}`;
  const reject = (
    reasons: string[],
    gates: GateResult[],
    sourcesChecked = 0,
    files: string[] = [],
  ): ItemOutcome => ({
    entry: {
      at: ctx.now.toISOString(),
      action: "reject",
      slug: meta.slug,
      path: isNew ? null : publicPath,
      title: meta.title,
      opportunityId: opportunity.id,
      reasons,
      sourcesChecked,
      costUsd: 0,
    },
    files,
    status: "rejected",
    gates,
  });

  const metaErrors: string[] = [];
  if (lane === "real-estate" && meta.capabilities.length === 0)
    metaErrors.push("real estate article needs at least one capability");
  if (service && !allowed.has(`/${service}`))
    metaErrors.push(`service page /${service} is not a live route yet`);
  const proofGap = serviceProofGap(lane, service);
  if (proofGap) metaErrors.push(proofGap);
  for (const capability of meta.capabilities)
    if (!CAPABILITY_SLUGS.includes(capability))
      metaErrors.push(`invalid capability: ${capability}`);
  for (const topic of meta.topics)
    if (!(TOPIC_VALUES as readonly string[]).includes(topic))
      metaErrors.push(`invalid topic: ${topic}`);
  if (isNew) {
    if (registry.some((entry) => entry.slug === meta.slug))
      metaErrors.push(`slug already live: ${meta.slug}`);
    if (ledgerSlugs(root).some((item) => item.slug === meta.slug))
      metaErrors.push(`slug reserved by review ledger: ${meta.slug}`);
    if (readArticle(root, meta.slug))
      metaErrors.push(`content/blog/${meta.slug}.mdx already exists (legacy)`);
  }
  const metaGate: GateResult = {
    name: "metadata",
    passed: metaErrors.length === 0,
    details: metaErrors,
  };
  if (!metaGate.passed) return reject(metaErrors, [metaGate]);

  // 4. FACT-CHECK (separate model + prompt, against fetched sources)
  const fc = await factCheck(draft.body, {
    llm,
    config,
    fetcher: deps.fetcher ?? defaultFetcher,
    topic: opportunity.queries[0] ?? meta.title,
    lane,
    root,
  });
  const fcGate: GateResult = {
    name: "fact-check",
    passed: fc.passed,
    details: [
      `${fc.claims} claims, ${fc.failed} unsupported, ${fc.sourcesChecked} sources fetched`,
      ...fc.reasons,
    ],
  };
  if (!fc.passed) return reject(fcGate.details, [metaGate, fcGate], fc.sourcesChecked);

  // 5a. Content gates (no files written yet)
  const contentGates = runContentGates(
    {
      root,
      slug: meta.slug,
      title: meta.title,
      description: meta.description,
      body: fc.body,
      mode: isNew ? "new" : "refresh",
      allowed,
      lane,
      service: service ?? undefined,
      previous: previous
        ? { body: previous.body, title: String(previous.metadata.title ?? "") }
        : undefined,
    },
    config,
  );
  contentGates.push(originalityGate(fc.body, fc.sourceTexts ?? [], config.gates.maxCopiedWords));
  const gates = [metaGate, fcGate, ...contentGates];
  if (contentGates.some((gate) => !gate.passed))
    return reject(failures(contentGates), gates, fc.sourcesChecked);

  // 6. Write + register, then repository gates; any failure rolls the item back completely.
  const tx = new FileTransaction();
  try {
    if (isNew) {
      writeArticle(
        root,
        meta.slug,
        renderMdx(
          {
            title: meta.title,
            description: meta.description,
            date: today,
            author: config.author,
            keywords: meta.keywords,
          },
          fc.body,
        ),
        tx,
      );
      registerArticle(root, meta, tx);
    } else {
      const metadata = previous?.metadata ?? {};
      const keywords = [
        ...new Set([
          ...(Array.isArray(metadata.keywords) ? metadata.keywords.map(String) : []),
          ...meta.keywords,
        ]),
      ].slice(0, 8);
      const date = String(metadata.date ?? today);
      writeArticle(
        root,
        meta.slug,
        renderMdx(
          {
            ...metadata,
            title: meta.title,
            description: meta.description,
            date,
            updated: today >= date ? today : date,
            keywords,
          },
          fc.body,
        ),
        tx,
      );
      syncLedgerRevision(root, meta.slug, today, tx);
    }
    const repoGates = deps.repoGates ?? commandRepoGates;
    const changedFiles = tx.files();
    const repoResults = [
      await repoGates.typecheck(root, changedFiles),
      await repoGates.institutionalCheck(root),
      await repoGates.registryTests(root),
    ];
    gates.push(...repoResults);
    if (repoResults.some((gate) => !gate.passed)) {
      const reasons = failures(repoResults);
      const evidence = ctx.dryRun
        ? null
        : quarantineCandidate(root, {
            at: ctx.now.toISOString(),
            stage: "content-repo-gates",
            slug: meta.slug,
            opportunityId: opportunity.id,
            reasons,
            artifacts: [
              {
                name: `content/blog/${meta.slug}.mdx`,
                content: readFileSync(articleFile(root, meta.slug), "utf8"),
              },
              ...(isNew ? [{ name: "research-entry", content: registryEntrySource(meta) }] : []),
            ],
          });
      tx.rollback();
      return reject(
        evidence ? [...reasons, `quarantined: ${evidence.dir}`] : reasons,
        gates,
        fc.sourcesChecked,
        evidence?.files.map((file) => path.join(root, file)) ?? [],
      );
    }
    if (ctx.dryRun) tx.rollback();
    return {
      entry: {
        at: ctx.now.toISOString(),
        action: isNew ? "publish" : "refresh",
        slug: meta.slug,
        path: publicPath,
        title: meta.title,
        opportunityId: opportunity.id,
        reasons: [
          meta.changeSummary || (isNew ? "new article" : `${opportunity.kind} refresh`),
          `fact-check: ${fc.claims} claims, ${fc.failed} fixed/removed`,
          `files: ${changedFiles.map((file) => path.relative(root, file)).join(", ")}`,
        ],
        sourcesChecked: fc.sourcesChecked,
        costUsd: 0,
      },
      files: ctx.dryRun ? [] : changedFiles,
      status: "done",
      gates,
    };
  } catch (error) {
    tx.rollback();
    throw error;
  }
}

/** In a dry run, exceptions are only printed; nothing is written to data/growth or emailed. */
function dryRunAware(raise: typeof raiseException, dryRun: boolean): typeof raiseException {
  if (!dryRun) return raise;
  return async (input) => {
    const raisedAt = new Date().toISOString();
    console[input.severity === "info" ? "log" : "warn"](
      `[dry-run exception:${input.severity}] ${input.component}: ${input.message}`,
    );
    return { ...input, id: `dry-run-${input.component}`, raisedAt, resolvedAt: null };
  };
}

export function slugFromPath(value: string | null): string | null {
  const match = /^\/blog\/([a-z0-9-]+)\/?$/.exec(value ?? "");
  return match?.[1] ?? null;
}

const failures = (gates: GateResult[]): string[] =>
  gates
    .filter((gate) => !gate.passed)
    .flatMap((gate) =>
      (gate.details.length ? gate.details : ["failed"]).map((d) => `${gate.name}: ${d}`),
    );
const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
const round = (value: number): number => Math.round(value * 10_000) / 10_000;

export { articleFile };

const PURPOSE_MODEL = { research: "research", write: "writer", factcheck: "factChecker" } as const;

/**
 * Primary: the owner's ChatGPT/Codex subscription (config `provider: codex`).
 * If that session is missing, expired beyond refresh, or out of usage, fall back to
 * the Anthropic API key for the rest of the run and raise a critical alert.
 */
async function buildLlm(
  config: ContentConfig,
  critical: (component: string, message: string) => Promise<unknown>,
  dryRun: boolean,
): Promise<ContentLlm | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const anthropic = apiKey ? createAnthropicLlm(apiKey, config) : null;
  if (config.provider !== "codex") {
    if (!anthropic)
      await critical("content.llm", "ANTHROPIC_API_KEY is not set; content cycle skipped.");
    return anthropic;
  }
  const store = fileSessionStore(defaultSessionFile());
  if (!store.load()) {
    if (!anthropic) {
      await critical(
        "content.llm",
        "No ChatGPT/Codex session and no ANTHROPIC_API_KEY; content cycle skipped. Run `npm run growth:codex-login`.",
      );
      return null;
    }
    await critical(
      "content.llm",
      "No ChatGPT/Codex session; using the Anthropic API this run. Run `npm run growth:codex-login`.",
    );
    return anthropicWithModels(anthropic, config);
  }
  const codex = createCodexLlm({ store, reasoning: config.codex.reasoning });
  const fallbackModels = config.fallback?.models;
  return withFallback(
    codex,
    fallbackModels ? anthropic : null,
    async (reason) => {
      const message = `ChatGPT/Codex subscription unavailable (${reason}); this run used the Anthropic API instead. Run \`npm run growth:codex-login\` if the session expired.`;
      if (dryRun) console.warn(`[content] ${message}`);
      else await critical("content.llm", message);
    },
    (purpose) => fallbackModels?.[PURPOSE_MODEL[purpose]] ?? "",
  );
}

function anthropicWithModels(anthropic: ContentLlm, config: ContentConfig): ContentLlm {
  const models = config.fallback?.models;
  return {
    complete: (request) =>
      anthropic.complete(
        models ? { ...request, model: models[PURPOSE_MODEL[request.purpose]] } : request,
      ),
  };
}
