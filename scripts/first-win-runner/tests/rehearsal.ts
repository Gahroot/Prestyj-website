#!/usr/bin/env npx tsx
/**
 * A pretend website with one invented build in its queue, for a full rehearsal of the real runner.
 * This spends real money on the model API, within FIRST_WIN_BUILD_BUDGET_USD and FIRST_WIN_CHECK_BUDGET_USD.
 *
 *   npx tsx scripts/first-win-runner/tests/rehearsal.ts [port] [build id]     then start the runner against it
 *
 * Type "open" or "close" and press Enter to ask for the public link or for its removal.
 */
import { createInterface } from "node:readline";
import { MockSite } from "./mock-site";
import { sampleBuild } from "./sample/build";

async function main(): Promise<void> {
  const site = await new MockSite().start(Number(process.argv[2] ?? 4319));
  const row = site.add({ ...sampleBuild, id: process.argv[3] ?? sampleBuild.id });
  console.log(`Pretend site: FIRST_WIN_SITE_URL=${site.url} FIRST_WIN_RUNNER_TOKEN=${site.token}`);
  let last = "";
  setInterval(() => {
    const line = JSON.stringify({
      status: row.status,
      attempt: row.attempt,
      stage: row.heartbeats.at(-1)?.stage,
      completion: row.completions.at(-1),
      publicUrls: row.publicUrls,
    });
    if (line !== last) console.log(`${new Date().toISOString()} ${(last = line)}`);
  }, 2000);
  createInterface({ input: process.stdin }).on("line", (line) => {
    if (line === "open" || line === "close") row.reveal = line;
  });
}
void main();
