// The Goal's verifier command: starts the app the way it will be hosted, waits for its
// health check, runs the build's own proof script, and checks every pass check was proven.
// This is EZ Coder's own proof. The runner checks again afterwards, from outside.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const WORK = "/workspace";
const GOAL_DIR =
  process.env.FW_GOAL_DIR ?? readFileSync(join(process.env.HOME, ".goal-dir"), "utf8");
const RESULTS = join(WORK, "checks", "results.json");
const LAST = join(GOAL_DIR, "verify-last.json");
const wanted = JSON.parse(readFileSync(join(GOAL_DIR, "checks.json"), "utf8"));

let run = 1;
try {
  run = JSON.parse(readFileSync(LAST, "utf8")).run + 1;
} catch {}

let app;
let appLog = "";
function finish(pass, lines) {
  try {
    if (app?.pid) process.kill(-app.pid, "SIGKILL");
  } catch {}
  writeFileSync(LAST, JSON.stringify({ run, pass, at: new Date().toISOString() }));
  console.log([`Verifier run ${run}: ${pass ? "PASS" : "FAIL"}`, ...lines].join("\n"));
  process.exit(pass ? 0 : 1);
}
const tail = (text) => text.slice(-2000);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (!existsSync(join(WORK, "start.sh"))) finish(false, ["/workspace/start.sh does not exist."]);
if (!existsSync(join(WORK, "checks.sh"))) finish(false, ["/workspace/checks.sh does not exist."]);

const port = await new Promise((resolve) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});
const home = mkdtempSync(join(tmpdir(), "fw-home-"));
const dataDir = mkdtempSync(join(tmpdir(), "fw-data-"));
const marker = join(home, "started");
writeFileSync(marker, "");
await sleep(1100);
app = spawn("bash", [join(WORK, "start.sh")], {
  cwd: WORK,
  detached: true,
  stdio: ["ignore", "pipe", "pipe"],
  // Only what the hosting container gives it. There its AI is at another address, so an app that
  // has this one written into it fails the independent test.
  env: {
    PATH: process.env.PATH,
    HOME: home,
    PORT: String(port),
    DATA_DIR: dataDir,
    NODE_ENV: "production",
    ANTHROPIC_BASE_URL: "http://gateway:8080",
    ANTHROPIC_API_KEY: "placeholder",
    AI_MODEL: readFileSync(join(process.env.HOME, ".ai-model"), "utf8"),
  },
});
for (const stream of [app.stdout, app.stderr])
  stream.on("data", (d) => (appLog = tail(appLog + d)));
const baseUrl = `http://127.0.0.1:${port}`;
let healthy = false;
for (let i = 0; i < 60 && !healthy && app.exitCode === null; i++) {
  healthy = await fetch(`${baseUrl}/healthz`).then(
    (r) => r.status === 200,
    () => false,
  );
  if (!healthy) await sleep(1000);
}
if (!healthy)
  finish(false, ["The app did not answer 200 on /healthz within 60 seconds.", tail(appLog)]);

mkdirSync(join(WORK, "checks"), { recursive: true });
rmSync(RESULTS, { force: true });
const checks = await new Promise((resolve) => {
  let output = "";
  const child = spawn("bash", [join(WORK, "checks.sh")], {
    cwd: WORK,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, BASE_URL: baseUrl },
  });
  const timer = setTimeout(() => child.kill("SIGKILL"), 7 * 60 * 1000);
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (d) => (output = tail(output + d)));
  child.on("close", (code) => (clearTimeout(timer), resolve({ code, output })));
});
if (checks.code !== 0) finish(false, [`checks.sh ended with code ${checks.code}.`, checks.output]);

let results;
try {
  results = JSON.parse(readFileSync(RESULTS, "utf8"));
} catch {
  finish(false, [
    "checks.sh did not write valid JSON to /workspace/checks/results.json.",
    checks.output,
  ]);
}
const lines = [];
let pass = Array.isArray(results);
for (const check of wanted) {
  const found = Array.isArray(results) && results.find((r) => r?.check?.trim?.() === check.trim());
  const ok =
    found?.pass === true && typeof found.evidence === "string" && found.evidence.trim() !== "";
  if (!ok) pass = false;
  lines.push(
    `- ${ok ? "PASS" : "FAIL"}: ${check} | ${found ? String(found.evidence).slice(0, 300) : "no result with exactly this text"}`,
  );
}
// At hosting time /workspace is read-only, so a write there would break the live app.
const written = execFileSync(
  "find",
  [
    WORK,
    "-newer",
    marker,
    "-type",
    "f",
    "-not",
    "-path",
    `${WORK}/checks/*`,
    "-not",
    "-path",
    `${WORK}/.git/*`,
    "-not",
    "-path",
    `${WORK}/.ezcoder/*`,
  ],
  { encoding: "utf8" },
).trim();
if (written) {
  pass = false;
  lines.push(
    `- FAIL: files under /workspace changed while the app ran (use $DATA_DIR instead): ${written.split("\n").slice(0, 5).join(", ")}`,
  );
}
finish(pass, lines);
