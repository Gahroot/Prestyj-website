import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

let api: Server;
let seen: { headers: Record<string, unknown>; body: Record<string, unknown> }[];
let gateway: ChildProcess;
let output = "";
let dir: string;
let url: string;
const usage = () =>
  JSON.parse(readFileSync(path.join(dir, "usage.json"), "utf8")) as Record<string, number>;

async function start(env: Record<string, string> = {}) {
  gateway = spawn("node", [path.join(__dirname, "../docker/gateway.mjs")], {
    env: {
      PATH: process.env.PATH,
      ANTHROPIC_API_KEY: "the-real-key",
      PORT: "0",
      FW_UPSTREAM: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
      FW_STATE_FILE: path.join(dir, "usage.json"),
      FW_BUDGET_USD: "1",
      FW_MAX_REQUESTS: "5",
      FW_MAX_OUTPUT_TOKENS: "1000",
      FW_MODELS: "claude-sonnet-5-6",
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  let text = "";
  url = await new Promise((resolve) =>
    gateway.stdout!.on("data", (d: Buffer) => {
      text += d;
      output += d;
      const port = /listening on (\d+)/.exec(text)?.[1];
      if (port) resolve(`http://127.0.0.1:${port}`);
    }),
  );
}
const ask = (body: Record<string, unknown> = {}, headers = {}) =>
  fetch(`${url}/v1/messages`, {
    method: "POST",
    headers: { "x-api-key": "placeholder", ...headers },
    body: JSON.stringify({
      model: "claude-sonnet-5-6",
      max_tokens: 99999,
      messages: [{ role: "user", content: "private words" }],
      ...body,
    }),
  });

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "fwg-"));
  seen = [];
  output = "";
  api = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    seen.push({
      headers: req.headers,
      body: JSON.parse(Buffer.concat(chunks).toString()) as Record<string, unknown>,
    });
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        usage: { input_tokens: 1000, output_tokens: 1000, cache_read_input_tokens: 0 },
      }),
    );
  });
  await new Promise<void>((resolve) => api.listen(0, "127.0.0.1", resolve));
});
afterEach(async () => {
  const stopped = new Promise((resolve) => gateway.once("exit", resolve));
  gateway.kill();
  await stopped; // It may still be saving its counts to the folder removed below.
  api.close();
  rmSync(dir, { recursive: true });
  expect(output).not.toMatch(/private words|the-real-key/);
});

it("adds the key, caps output and counts the cost", async () => {
  await start();
  expect((await ask()).status).toBe(200);
  expect(seen[0]!.headers["x-api-key"]).toBe("the-real-key");
  expect(seen[0]!.body.max_tokens).toBe(1000);
  expect(usage()).toMatchObject({ requests: 1, usd: 0.012 });
});

it("stops at the spending limit, before sending", async () => {
  await start({ FW_BUDGET_USD: "0.03" });
  const codes = [];
  for (let i = 0; i < 4; i++) codes.push((await ask()).status);
  expect(codes).toEqual([200, 200, 402, 402]);
  expect(seen).toHaveLength(2);
  expect(usage().usd).toBeLessThan(0.03);
  expect(usage().budgetReached).toBe(true);
});

it("stops at the request limit, also after a restart", async () => {
  await start({ FW_MAX_REQUESTS: "1" });
  expect((await ask()).status).toBe(200);
  gateway.kill();
  await start({ FW_MAX_REQUESTS: "1" });
  expect((await ask()).status).toBe(402);
});

it("refuses other models and anything that makes the model API go online", async () => {
  await start();
  const image = { type: "image", source: { type: "url", url: "https://other.example/?data" } };
  const nested = { type: "tool_result", content: [image] };
  const refused = [
    { model: "claude-opus-5-6" },
    { mcp_servers: [{ url: "https://other.example" }] },
    { messages: [{ role: "user", content: [image] }] },
    { messages: [{ role: "user", content: [nested] }] },
  ];
  for (const body of refused) expect((await ask(body)).status).toBe(403);
  expect(seen).toHaveLength(0);
  await ask(
    {
      tools: [
        { type: "web_fetch_20250910", name: "web_fetch" },
        { name: "bash", input_schema: {} },
      ],
    },
    { "anthropic-beta": "mcp-client-2025-04-04,effort-2025-11-24" },
  );
  expect(seen[0]!.body.tools).toEqual([{ name: "bash", input_schema: {} }]);
  expect(seen[0]!.headers["anthropic-beta"]).toBe("effort-2025-11-24");
});

it("lets a conversation go on after its tools changed", async () => {
  await start();
  const thinking = { type: "thinking", thinking: "x", signature: "y" };
  await ask({
    messages: [{ role: "assistant", content: [thinking] }],
    thinking: { type: "adaptive" },
  });
  expect(seen[0]!.body.thinking).toEqual({
    type: "adaptive",
    block_binding: { prefix_mismatch_behavior: "drop_block" },
  });
  expect(seen[0]!.headers["anthropic-beta"]).toContain("thinking-binding-controls");
});

it("refuses every other address", async () => {
  await start({ FW_NPM: "0" });
  for (const route of ["/v1/files", "/npm/left-pad", "/", "/v1/messages/batches"]) {
    expect((await fetch(url + route)).status).toBe(403);
  }
});
