// The independent check: a fresh agent with a browser and read-only text copies of the files the
// prospect sent. It gets the pass checks and the running app's address, nothing about how the app
// was built. Writes /home/node/out/.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const HOME = process.env.HOME;
const OUT = `${HOME}/out`;
const { system, message, model, maxTurns } = JSON.parse(
  readFileSync(`${HOME}/in/check.json`, "utf8"),
);
mkdirSync(OUT, { recursive: true });
mkdirSync(`${HOME}/.ezcoder`, { recursive: true });
mkdirSync(`${HOME}/session`, { recursive: true });
writeFileSync(
  `${HOME}/.ezcoder/auth.json`,
  JSON.stringify({
    anthropic: {
      accessToken: "placeholder-the-gateway-adds-the-real-key",
      refreshToken: "",
      expiresAt: 4102444800000,
    },
  }),
);

spawnSync("python3", ["/opt/first-win/sources.py", `${HOME}/in/files`, `${HOME}/session/source`], {
  timeout: 180_000,
});

const child = spawn(
  "ezcoder",
  [
    "--json",
    "--provider",
    "anthropic",
    "--model",
    model,
    "--max-turns",
    String(maxTurns),
    "--tools",
    "browser,read,grep",
    "--system-prompt",
    system,
    message,
  ],
  { cwd: `${HOME}/session`, stdio: ["ignore", "pipe", "pipe"] },
);
let turnText = "";
let lastText = "";
let error = "";
let browserCalls = 0;
const browserIds = new Set();
const shots = [];
createInterface({ input: child.stdout }).on("line", (line) => {
  let event;
  try {
    event = JSON.parse(line);
  } catch {
    return;
  }
  if (event.type === "text_delta") turnText += event.text;
  if (event.type === "turn_end") {
    if (turnText.trim()) lastText = turnText;
    turnText = "";
  }
  if (event.type === "tool_call_start" && event.name === "browser") {
    browserCalls++;
    browserIds.add(event.toolCallId);
  }
  // Only the browser makes proof: reading a file never counts as having used the app.
  if (event.type === "tool_call_end" && browserIds.has(event.toolCallId)) {
    const text =
      typeof event.result === "string" ? event.result : JSON.stringify(event.result ?? "");
    for (const match of text.matchAll(/(\/[^\s",\\]+\.png)/g))
      if (!shots.includes(match[1])) shots.push(match[1]);
  }
  if (event.type === "error") error = String(event.message).slice(0, 300);
});
child.stderr.on("data", (d) => (error = (error + d).slice(-300)));
child.on("close", (code) => {
  const saved = [];
  for (const shot of shots.slice(0, 24)) {
    const name = `shot-${String(saved.length + 1).padStart(2, "0")}.png`;
    try {
      copyFileSync(shot, `${OUT}/${name}`);
      saved.push({ name, from: shot.split("/").pop() });
    } catch {}
  }
  writeFileSync(
    `${OUT}/verdict.json`,
    JSON.stringify({
      code,
      text: turnText.trim() ? turnText : lastText,
      error,
      browserCalls,
      shots: saved,
    }),
  );
  process.exit(0);
});
