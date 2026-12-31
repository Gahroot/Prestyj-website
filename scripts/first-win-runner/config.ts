import { existsSync } from "node:fs";
import { homedir, hostname } from "node:os";
import path from "node:path";
import { z } from "zod";
import { RunnerError } from "./log";

const number = (fallback: number) => z.coerce.number().positive().default(fallback);
const whole = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const EnvSchema = z.object({
  FIRST_WIN_SITE_URL: z.url(),
  FIRST_WIN_RUNNER_TOKEN: z.string().min(16),
  ANTHROPIC_API_KEY: z.string().min(16),
  FIRST_WIN_RUNNER_ID: z
    .string()
    .regex(/^[\w.-]{1,64}$/)
    .default(
      hostname()
        .replace(/[^\w.-]/g, "-")
        .slice(0, 64) || "runner",
    ),
  FIRST_WIN_STATE_DIR: z.string().default(path.join(homedir(), ".first-win-runner")),
  FIRST_WIN_BIND_ADDRESS: z.ipv4().default("127.0.0.1"),
  FIRST_WIN_PORT_START: z.coerce.number().int().min(1024).max(65000).default(42100),
  FIRST_WIN_SUBNET: z
    .string()
    .regex(/^\d{1,3}\.\d{1,3}$/)
    .default("10.213"),
  FIRST_WIN_BUILD_MODEL: z.string().default("claude-opus-5-6"),
  FIRST_WIN_CHECK_MODEL: z.string().default("claude-sonnet-5-6"),
  FIRST_WIN_APP_MODEL: z.string().default("claude-sonnet-5-6"),
  FIRST_WIN_BUILD_BUDGET_USD: number(15),
  FIRST_WIN_CHECK_BUDGET_USD: number(4),
  FIRST_WIN_APP_BUDGET_USD: number(3),
  FIRST_WIN_MAX_MODEL_REQUESTS: whole(800),
  FIRST_WIN_MAX_OUTPUT_TOKENS: whole(32_000),
  FIRST_WIN_MAX_HOURS: number(4),
  FIRST_WIN_CONCURRENCY: whole(1),
  FIRST_WIN_MAX_HOSTED: whole(20),
  FIRST_WIN_REPAIR_ROUNDS: z.coerce.number().int().min(0).max(5).default(2),
  FIRST_WIN_BUILD_CPUS: number(2),
  FIRST_WIN_BUILD_MEMORY_MB: whole(4096),
  FIRST_WIN_BUILD_DISK_MB: whole(6144),
  FIRST_WIN_KEEP_FAILED: z.enum(["true", "false"]).default("false"),
});

export interface Config {
  siteUrl: string;
  runnerToken: string;
  modelKey: string;
  runnerId: string;
  stateDir: string;
  bindAddress: string;
  portStart: number;
  subnet: string;
  buildModel: string;
  checkModel: string;
  /** The model a finished app may use to do its work. */
  appModel: string;
  buildBudgetUsd: number;
  checkBudgetUsd: number;
  /** The most a finished app may spend, in testing and again once it is hosted. */
  appBudgetUsd: number;
  maxModelRequests: number;
  maxOutputTokens: number;
  maxMs: number;
  concurrency: number;
  maxHosted: number;
  repairRounds: number;
  buildCpus: number;
  buildMemoryMb: number;
  buildDiskMb: number;
  keepFailed: boolean;
  /** How often the loops run. Tests shorten these. */
  timing: {
    claimMs: number;
    heartbeatMs: number;
    revealMs: number;
    pollMs: number;
    retryMs: number;
  };
}

/** Reads settings from the environment. Names the bad setting, never its value. */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const filled = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const parsed = EnvSchema.safeParse(filled);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new RunnerError(
      `These settings are missing or not valid: ${names.join(", ")}. See README.md.`,
    );
  }
  const e = parsed.data;
  const site = new URL(e.FIRST_WIN_SITE_URL);
  if (site.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(site.hostname)) {
    throw new RunnerError(
      "FIRST_WIN_SITE_URL must start with https:// (http is allowed for localhost).",
    );
  }
  return {
    siteUrl: site.origin,
    runnerToken: e.FIRST_WIN_RUNNER_TOKEN,
    modelKey: e.ANTHROPIC_API_KEY,
    runnerId: e.FIRST_WIN_RUNNER_ID,
    stateDir: path.resolve(e.FIRST_WIN_STATE_DIR),
    bindAddress: e.FIRST_WIN_BIND_ADDRESS,
    portStart: e.FIRST_WIN_PORT_START,
    subnet: e.FIRST_WIN_SUBNET,
    buildModel: e.FIRST_WIN_BUILD_MODEL,
    checkModel: e.FIRST_WIN_CHECK_MODEL,
    appModel: e.FIRST_WIN_APP_MODEL,
    buildBudgetUsd: e.FIRST_WIN_BUILD_BUDGET_USD,
    checkBudgetUsd: e.FIRST_WIN_CHECK_BUDGET_USD,
    appBudgetUsd: e.FIRST_WIN_APP_BUDGET_USD,
    maxModelRequests: e.FIRST_WIN_MAX_MODEL_REQUESTS,
    maxOutputTokens: e.FIRST_WIN_MAX_OUTPUT_TOKENS,
    maxMs: e.FIRST_WIN_MAX_HOURS * 3_600_000,
    concurrency: e.FIRST_WIN_CONCURRENCY,
    maxHosted: e.FIRST_WIN_MAX_HOSTED,
    repairRounds: e.FIRST_WIN_REPAIR_ROUNDS,
    buildCpus: e.FIRST_WIN_BUILD_CPUS,
    buildMemoryMb: e.FIRST_WIN_BUILD_MEMORY_MB,
    buildDiskMb: e.FIRST_WIN_BUILD_DISK_MB,
    keepFailed: e.FIRST_WIN_KEEP_FAILED === "true",
    timing: {
      claimMs: 30_000,
      heartbeatMs: 60_000,
      revealMs: 5_000,
      pollMs: 5_000,
      retryMs: 15_000,
    },
  };
}

/** Settings file next to this script. Values already in the environment win. */
export function loadEnvFile(file = path.join(__dirname, ".env")): void {
  if (existsSync(file)) process.loadEnvFile(file);
}
