// The build's only way out. Allows two things and refuses everything else:
//   POST /v1/messages   -> the model API, with the real key added here, under a spending cap
//   GET  /npm/<package> -> the public npm registry, read only
// It never logs request contents. Usage totals are kept in /state/usage.json.
import { createServer } from "node:http";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { Readable } from "node:stream";

const env = process.env;
const KEY = env.ANTHROPIC_API_KEY;
const UPSTREAM = env.FW_UPSTREAM ?? "https://api.anthropic.com";
const NPM_UPSTREAM = env.FW_NPM_UPSTREAM ?? "https://registry.npmjs.org";
const STATE = env.FW_STATE_FILE ?? "/state/usage.json";
const BUDGET_USD = Number(env.FW_BUDGET_USD);
const MAX_REQUESTS = Number(env.FW_MAX_REQUESTS);
const MAX_OUTPUT_TOKENS = Number(env.FW_MAX_OUTPUT_TOKENS);
const MODELS = new Set((env.FW_MODELS ?? "").split(",").filter(Boolean));
const NPM_ON = env.FW_NPM === "1";
const NPM_MAX_BYTES = 3 * 1024 ** 3;
const MAX_BODY_BYTES = 32 * 1024 ** 2;

// US dollars per million tokens (platform.claude.com/docs/en/about-claude/pricing, December 2026).
// A model that is not listed is refused, because its spend could not be capped.
const PRICES = {
  "claude-fable-5-2": { input: 8, write5m: 10, write1h: 16, read: 0.2, output: 40 },
  "claude-opus-5-6": { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
  "claude-opus-5-5": { input: 4, write5m: 5, write1h: 8, read: 0.2, output: 20 },
  "claude-sonnet-5-6": { input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
  "claude-sonnet-5-5": { input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
  // Priced at the higher over-100,000-token rate, so the cap can only be early, never late.
  "claude-haiku-5-5": { input: 0.5, write5m: 0.625, write1h: 1, read: 0.05, output: 2.5 },
};

if (!KEY || !(BUDGET_USD > 0) || !(MAX_REQUESTS > 0) || !(MAX_OUTPUT_TOKENS > 0)) {
  console.error("gateway: missing settings");
  process.exit(1);
}

let usage = {
  requests: 0,
  refused: 0,
  usd: 0,
  inputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  outputTokens: 0,
  budgetReached: false,
  npmRequests: 0,
  npmBytes: 0,
};
try {
  usage = { ...usage, ...JSON.parse(readFileSync(STATE, "utf8")) };
} catch {}
let reservedUsd = 0;
function save() {
  writeFileSync(`${STATE}.tmp`, JSON.stringify(usage));
  renameSync(`${STATE}.tmp`, STATE);
}
save();

function refuse(res, status, message) {
  usage.refused++;
  save();
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify({ type: "error", error: { type: "gateway_refused", message } }));
}

// Everything here is a plain model request. Left out on purpose: anything that would let the
// model API itself reach the internet or keep data (mcp_servers, container, file ids, URLs).
const BODY_KEYS = [
  "model",
  "messages",
  "system",
  "tools",
  "tool_choice",
  "max_tokens",
  "stream",
  "thinking",
  "output_config",
  "metadata",
  "temperature",
  "top_p",
  "top_k",
  "stop_sequences",
  "cache_control",
  "context_management",
];
const BETAS =
  /^(interleaved-thinking|extended-cache-ttl|prompt-caching|fine-grained-tool-streaming|context-management|compact|effort|context-1m|token-efficient-tools)-/;
const CLIENT_TOOL = /^(custom|bash_|text_editor_|memory_|computer_)/;

/** True when content asks the model API to fetch a URL or a stored file. */
function hasRemoteSource(value) {
  if (Array.isArray(value)) return value.some(hasRemoteSource);
  if (!value || typeof value !== "object") return false;
  const type = value.source?.type;
  if (
    ["image", "document", "video", "container_upload", "search_result"].includes(value.type) &&
    type &&
    !["base64", "text", "content"].includes(type)
  )
    return true;
  return hasRemoteSource(value.content) || hasRemoteSource(value.source?.content);
}

/** Text is counted at 2.5 bytes a token, which overestimates; pictures at a flat amount. */
function estimateInputTokens(body) {
  let extra = 0;
  const text = JSON.stringify(body, (key, value) => {
    if (key === "source" && value?.type === "base64" && typeof value.data === "string") {
      extra += value.media_type?.startsWith("image/") ? 5000 : value.data.length / 10;
      return null;
    }
    return value;
  });
  return Buffer.byteLength(text) / 2.5 + extra;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function costOf(price, u) {
  const write1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const write5m = Math.max(0, (u.cache_creation_input_tokens ?? 0) - write1h);
  return (
    ((u.input_tokens ?? 0) * price.input +
      write5m * price.write5m +
      write1h * price.write1h +
      (u.cache_read_input_tokens ?? 0) * price.read +
      (u.output_tokens ?? 0) * price.output) /
    1e6
  );
}

async function model(req, res) {
  let body;
  try {
    body = JSON.parse((await readBody(req)).toString("utf8"));
  } catch {
    return refuse(res, 400, "The request could not be read.");
  }
  const price = MODELS.has(body?.model) ? PRICES[body.model] : undefined;
  if (!price) return refuse(res, 403, "This model is not allowed here.");
  if (
    body.mcp_servers ||
    body.container ||
    hasRemoteSource(body.messages) ||
    hasRemoteSource(body.system)
  ) {
    return refuse(res, 403, "Requests that make the model API fetch something are not allowed.");
  }
  const clean = {};
  for (const key of BODY_KEYS) if (body[key] !== undefined) clean[key] = body[key];
  // Server tools (web search, web fetch, code execution) would be a way onto the internet.
  if (Array.isArray(clean.tools)) {
    clean.tools = clean.tools.filter((tool) => !tool?.type || CLIENT_TOOL.test(tool.type));
    if (clean.tools.length === 0) {
      delete clean.tools;
      delete clean.tool_choice;
    }
  }
  clean.max_tokens = Math.min(Number(clean.max_tokens) || 1024, MAX_OUTPUT_TOKENS);
  if (clean.thinking?.budget_tokens >= clean.max_tokens)
    clean.thinking.budget_tokens = clean.max_tokens - 1;

  // EZ Coder adds tools during a conversation. The API then rejects the thinking it sent back
  // earlier; this setting makes it drop that thinking instead of failing the whole worker.
  const replaysThinking = JSON.stringify(clean.messages ?? []).includes('"thinking"');
  if (replaysThinking) {
    clean.thinking = {
      ...clean.thinking,
      block_binding: { prefix_mismatch_behavior: "drop_block" },
    };
  }

  // Set aside the most this request could cost before sending it, so the cap cannot be passed.
  const reserve =
    (estimateInputTokens(clean) * price.write1h + clean.max_tokens * price.output) / 1e6;
  if (usage.requests >= MAX_REQUESTS || usage.usd + reservedUsd + reserve > BUDGET_USD) {
    usage.budgetReached = true;
    return refuse(res, 402, "The spending limit for this build has been reached. Do not retry.");
  }
  usage.requests++;
  reservedUsd += reserve;
  save();

  const abort = new AbortController();
  res.on("close", () => abort.abort());
  let seen; // usage reported by the API
  let complete = false;
  let started = false;
  try {
    const betas = String(req.headers["anthropic-beta"] ?? "")
      .split(",")
      .map((b) => b.trim())
      .filter((b) => BETAS.test(b));
    if (replaysThinking) betas.push("thinking-binding-controls-2026-08-01");
    const upstream = await fetch(`${UPSTREAM}/v1/messages`, {
      method: "POST",
      signal: abort.signal,
      redirect: "error",
      headers: {
        "content-type": "application/json",
        "x-api-key": KEY,
        "anthropic-version": "2023-06-01",
        ...(betas.length ? { "anthropic-beta": betas.join(",") } : {}),
      },
      body: JSON.stringify(clean),
    });
    started = upstream.ok;
    const headers = { "content-type": upstream.headers.get("content-type") ?? "application/json" };
    for (const name of ["retry-after", "request-id"])
      if (upstream.headers.get(name)) headers[name] = upstream.headers.get(name);
    res.writeHead(upstream.status, headers);
    if (!upstream.ok || !clean.stream) {
      const text = await upstream.text();
      if (upstream.ok) seen = JSON.parse(text).usage;
      complete = true;
      return res.end(text);
    }
    let pending = "";
    const decoder = new TextDecoder();
    for await (const chunk of Readable.fromWeb(upstream.body)) {
      if (!res.write(chunk)) await new Promise((r) => (res.once("drain", r), res.once("close", r)));
      pending += decoder.decode(chunk, { stream: true });
      const lines = pending.split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:") || !/"message_(start|delta|stop)"/.test(line)) continue;
        try {
          const event = JSON.parse(line.slice(5));
          if (event.type === "message_start") seen = { ...event.message.usage };
          if (event.type === "message_delta") {
            for (const [k, v] of Object.entries(event.usage ?? {}))
              if (v !== null) seen = { ...seen, [k]: v };
            complete = true;
          }
        } catch {}
      }
    }
    res.end();
  } catch {
    if (!res.headersSent) {
      res.writeHead(502, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          type: "error",
          error: { type: "api_error", message: "The model API could not be reached." },
        }),
      );
    } else res.destroy();
  } finally {
    reservedUsd -= reserve;
    if (seen) {
      // Cut off part-way: the output count is unknown, so charge the most it could have been.
      if (!complete) seen.output_tokens = clean.max_tokens;
      usage.usd += costOf(price, seen);
      usage.inputTokens += seen.input_tokens ?? 0;
      usage.cacheReadTokens += seen.cache_read_input_tokens ?? 0;
      usage.cacheWriteTokens += seen.cache_creation_input_tokens ?? 0;
      usage.outputTokens += seen.output_tokens ?? 0;
    } else if (started) usage.usd += reserve;
    save();
  }
}

const NPM_PATH =
  /^\/npm\/((?:@[a-z0-9_.~-]+(?:\/|%2f))?[a-z0-9_.~-]+(?:\/-\/[a-z0-9_.~@%+-]+\.tgz|\/[a-z0-9_.~^<>=*+-]+)?)$/i;

async function npm(req, res) {
  const match = NPM_PATH.exec(req.url);
  if (
    !NPM_ON ||
    !["GET", "HEAD"].includes(req.method) ||
    !match ||
    req.url.length > 300 ||
    req.url.includes("..")
  ) {
    return refuse(res, 403, "Only reading public npm packages is allowed.");
  }
  if (usage.npmBytes > NPM_MAX_BYTES)
    return refuse(res, 403, "The package download limit has been reached.");
  usage.npmRequests++;
  try {
    const upstream = await fetch(`${NPM_UPSTREAM}/${match[1]}`, {
      method: req.method,
      redirect: "error",
      headers: { accept: String(req.headers.accept ?? "*/*").slice(0, 200) },
    });
    const type = upstream.headers.get("content-type") ?? "application/octet-stream";
    if (type.includes("json")) {
      // Point tarball links back at this gateway, for every package manager.
      const text = (await upstream.text()).replaceAll(
        `${NPM_UPSTREAM}/`,
        `http://${req.headers.host}/npm/`,
      );
      usage.npmBytes += text.length;
      res.writeHead(upstream.status, { "content-type": type });
      return res.end(text);
    }
    res.writeHead(upstream.status, { "content-type": type });
    if (!upstream.body) return res.end();
    for await (const chunk of Readable.fromWeb(upstream.body)) {
      usage.npmBytes += chunk.length;
      if (!res.write(chunk)) await new Promise((r) => (res.once("drain", r), res.once("close", r)));
    }
    res.end();
  } catch {
    if (!res.headersSent) refuse(res, 502, "The npm registry could not be reached.");
    else res.destroy();
  } finally {
    save();
  }
}

const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  const handler =
    req.method === "POST" && path === "/v1/messages"
      ? model
      : path.startsWith("/npm/")
        ? npm
        : undefined;
  if (handler) return void handler(req, res).catch(() => res.destroy());
  if (req.method === "HEAD" || path === "/healthz") return void res.writeHead(200).end();
  refuse(res, 403, "This address is not allowed.");
});
server.requestTimeout = 0;
// Proxy-style requests ("CONNECT host:443") are never tunnelled.
server.on("connect", (_req, socket) => {
  usage.refused++;
  save();
  socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
});
server.listen(Number(env.PORT ?? 8080), () =>
  console.log(`gateway: listening on ${server.address().port}`),
);
process.on("SIGTERM", () => process.exit(0));
