import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteApi } from "../api";
import { type Config, loadConfig } from "../config";
import { Runner } from "../runner";
import { handleFor } from "../sandbox";
import { Store } from "../store";
import { FakeDocker, FakeSandbox } from "./fake-sandbox";
import { MockSite } from "./mock-site";

const SECRET_TEXT = "Zanzibar-Holdings-Private";
const checks = [`${SECRET_TEXT} can see what it owns`, "Restricted entities stay hidden"];

let site: MockSite;
let fake: FakeDocker;
let dir: string;
let config: Config;
let logs: string[];
let live: { runner: Runner; done: Promise<void>; unlock: () => void }[];

/** Whether the public address answers, and whether this computer is online. */
let reachable = true;
let online = true;

async function launch() {
  const store = new Store(dir);
  const unlock = await store.lock();
  const runner = new Runner(
    config,
    new SiteApi(site.url, site.token, config.runnerId),
    store,
    (handle) => new FakeSandbox(handle, config, fake),
    (line) => logs.push(line),
    {
      door: async () => (reachable ? (fake.doors.get(handle) ? "open" : "locked") : null),
      online: async () => online,
    },
  );
  const entry = { runner, done: runner.run(), unlock };
  live.push(entry);
  return entry;
}
async function halt(entry: (typeof live)[number]) {
  entry.runner.stop();
  await entry.done;
  entry.unlock();
  live = live.filter((l) => l !== entry);
}
const add = (over = {}) =>
  site.add({
    id: "build-1",
    goal: `Help ${SECRET_TEXT}`,
    prd: `# ${SECRET_TEXT}`,
    passChecks: checks,
    files: [
      {
        id: "f1",
        name: "../../etc/Entities (final).csv",
        mime: "text/csv",
        data: Buffer.from(`name\n${SECRET_TEXT}`),
      },
    ],
    ...over,
  });
const until = (check: () => void) => vi.waitFor(check, { timeout: 5000, interval: 10 });
const handle = handleFor("build-1");
const kept = () => readdirSync(path.join(dir, "builds"));

beforeEach(async () => {
  reachable = online = true;
  site = await new MockSite().start();
  fake = new FakeDocker();
  dir = mkdtempSync(path.join(tmpdir(), "fwr-"));
  logs = [];
  live = [];
  config = {
    ...loadConfig({
      FIRST_WIN_SITE_URL: site.url,
      FIRST_WIN_RUNNER_TOKEN: site.token,
      ANTHROPIC_API_KEY: "not-a-real-key-0123456789",
      FIRST_WIN_STATE_DIR: dir,
      FIRST_WIN_RUNNER_ID: "test-runner",
      FIRST_WIN_PORT_START: "42700",
    }),
    timing: { claimMs: 20, heartbeatMs: 20, revealMs: 20, pollMs: 5, retryMs: 5 },
  };
});
afterEach(async () => {
  const everything =
    logs.join("\n") + JSON.stringify([...site.rows.values()].map((r) => r.heartbeats));
  vi.restoreAllMocks();
  for (const entry of [...live]) await halt(entry);
  await fake.close();
  await site.stop();
  rmSync(dir, { recursive: true, force: true });
  // In every test: nothing private in the log or in heartbeat notes.
  for (const secret of [SECRET_TEXT, site.token, "not-a-real-key", "Entities", "__open"])
    expect(everything).not.toContain(secret);
});

describe("a build", () => {
  it("is claimed, built, tested and reported ready with evidence", async () => {
    const row = add();
    await launch();
    await until(() => expect(row.status).toBe("ready"));
    expect(row.completions).toHaveLength(1);
    expect(row.completions[0]).toMatchObject({
      status: "ready",
      privateUrl: "http://127.0.0.1:42700",
      checks: checks.map((check, i) => ({ check, pass: true, evidence: `saw ${i + 1}` })),
    });
    expect(row.heartbeats.map((h) => h.stage)).toContain("preparing");
    await until(() => expect(fake.calls).toContain("workshop"));
    expect(JSON.parse(readFileSync(path.join(dir, "history.jsonl"), "utf8"))).toMatchObject({
      outcome: "ready",
      buildUsd: 0.5,
    });
  });

  it("keeps the lease alive while it works", async () => {
    fake.onBuild = () => {};
    site.leaseMs = 200;
    const row = add();
    await launch();
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(row).toMatchObject({ status: "building", attempt: 1 });
    expect(row.heartbeats.length).toBeGreaterThan(5);
  });

  it("only runs as many as allowed at once", async () => {
    fake.onBuild = () => {};
    add();
    add({ id: "build-2" });
    await launch();
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(fake.calls.filter((c) => c.startsWith("build"))).toHaveLength(1);
    expect([...site.rows.values()].filter((r) => r.status === "booked")).toHaveLength(1);
  });

  it("gives files harmless names", async () => {
    fake.onBuild = () => {};
    add();
    await launch();
    await until(() => expect(fake.calls).toContain("build 0"));
    const work = fake.volumes.get(`fw-${handle}-work`)!;
    expect([...work.keys()].sort()).toEqual(["PRD.md", "input/Entities-final-.csv"]);
  });
});

describe("failure", () => {
  it("refuses a file whose checksum does not match", async () => {
    const row = add({
      files: [
        {
          id: "f",
          name: "a.csv",
          mime: "text/csv",
          data: Buffer.from("x"),
          sha256: "0".repeat(64),
        },
      ],
    });
    await launch();
    await until(() => expect(row.status).toBe("failed"));
    expect(row.completions[0]!.error).toContain("did not arrive intact");
    expect(fake.calls.some((c) => c.startsWith("build"))).toBe(false);
    await until(() => expect(kept()).toEqual([]));
  });

  it("says plainly when EZ Coder stopped early, with what its own test showed", async () => {
    fake.onBuild = (s) => {
      fake.volumes
        .get(s.v.work)!
        .set(
          "checks/results.json",
          Buffer.from(JSON.stringify([{ check: checks[0], pass: true, evidence: "e" }])),
        );
      s.finishBuild("blocked");
    };
    const row = add();
    await launch();
    await until(() => expect(row.status).toBe("failed"));
    expect(row.completions[0]).toMatchObject({
      status: "failed",
      error: expect.stringContaining("stopped before"),
      checks: [{ pass: true }, { pass: false }],
    });
  });

  it("does not believe a Goal that says it passed: the independent test decides", async () => {
    fake.onCheck = () => fake.verdict([true, false]);
    const row = add();
    await launch();
    await until(() => expect(row.status).toBe("failed"));
    expect(fake.calls.filter((c) => c.startsWith("build"))).toEqual([
      "build 0",
      "build 1",
      "build 2",
    ]);
    expect(row.completions[0]!.error).toContain("independent test found");
  });

  it("repairs what the independent test found", async () => {
    fake.onCheck = (n) => fake.verdict([true, n > 1]);
    const row = add();
    await launch();
    await until(() => expect(row.status).toBe("ready"));
    expect(fake.calls.filter((c) => c.startsWith("build"))).toEqual(["build 0", "build 1"]);
  });

  it("is not ready when the tester never finished", async () => {
    fake.onCheck = () => ({ ...fake.verdict(true), browserCalls: 0 });
    const row = add();
    await launch();
    await until(() => expect(row.status).toBe("failed"));
    expect(row.completions[0]!.error).toContain("not proven");
  });

  it("reports the spending limit", async () => {
    fake.spent = { budgetReached: true };
    fake.onBuild = (s) => s.finishBuild("failed");
    const row = add();
    await launch();
    await until(() => expect(row.completions[0]?.error).toContain("spending limit"));
  });

  it("reports the time limit", async () => {
    config.maxMs = 60;
    fake.onBuild = () => {};
    const row = add();
    await launch();
    await until(() => expect(row.completions[0]?.error).toContain("ran out of time"));
  });

  it("keeps a finished build through a site outage", async () => {
    const row = add();
    fake.onCheck = () => {
      site.outage = 503;
      return fake.verdict(true);
    };
    await launch();
    await until(() => expect(fake.calls).toContain("check"));
    await new Promise((resolve) => setTimeout(resolve, 300));
    site.outage = null;
    await until(() => expect(row.status).toBe("ready"));
    expect(fake.calls.filter((c) => c.startsWith("build"))).toHaveLength(1);
  });
});

describe("losing or cancelling a build", () => {
  it("stops and removes everything when the lease is lost", async () => {
    fake.onBuild = () => {};
    const row = add();
    await launch();
    await until(() => expect(fake.calls).toContain("build 0"));
    row.leaseToken = "someone-else";
    await until(() => expect(kept()).toEqual([]));
    expect(fake.containers.size + fake.volumes.size).toBe(0);
    expect(row.completions).toEqual([]);
    expect(row.publicUrls).toEqual([]);
  });

  it("stops and removes everything when cancelled", async () => {
    fake.onBuild = () => {};
    const row = add();
    await launch();
    await until(() => expect(fake.calls).toContain("build 0"));
    row.cancel = true;
    await until(() => expect(kept()).toEqual([]));
    expect(fake.containers.size + fake.volumes.size).toBe(0);
    expect(row.completions).toEqual([]);
  });
});

describe("restart", () => {
  it("picks up a running build without starting it twice", async () => {
    let running: FakeSandbox | undefined;
    fake.onBuild = (s) => void (running = s);
    const row = add();
    const first = await launch();
    await until(() => expect(running).toBeDefined());
    await halt(first);
    expect(fake.containers.get(`fw-${handle}-build`)?.running).toBe(true);
    await launch();
    await new Promise((resolve) => setTimeout(resolve, 60));
    running!.finishBuild("passed");
    await until(() => expect(row.status).toBe("ready"));
    expect(row.attempt).toBe(1);
    expect(fake.calls.filter((c) => c.startsWith("build"))).toEqual(["build 0"]);
  });

  it("carries on when the build container died with the machine", async () => {
    fake.onBuild = (s) => {
      if (fake.calls.filter((c) => c.startsWith("build")).length > 1) s.finishBuild("passed");
    };
    const row = add();
    const first = await launch();
    await until(() => expect(fake.calls).toContain("build 0"));
    await halt(first);
    fake.containers.set(`fw-${handle}-build`, { running: false, exitCode: 255 });
    await launch();
    await until(() => expect(row.status).toBe("ready"));
    expect(row.attempt).toBe(1);
  });

  it("drops a build that was given to another runner while it was off", async () => {
    fake.onBuild = () => {};
    const row = add();
    const first = await launch();
    await until(() => expect(fake.calls).toContain("build 0"));
    await halt(first);
    row.leaseToken = "someone-else";
    await launch();
    await until(() => expect(kept()).toEqual([]));
    expect(fake.calls.filter((c) => c.startsWith("build"))).toHaveLength(1);
  });

  it("allows only one runner per folder", async () => {
    await launch();
    await expect(new Store(dir).lock()).rejects.toThrow("already using");
  });
});

describe("links", () => {
  const tunnels = () => fake.calls.filter((call) => call === "tunnel").length;
  const jump = (minutes: number) => {
    const now = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => now + minutes * 60_000);
  };
  const ready = async () => {
    const row = add();
    await launch();
    await until(() => expect(row.status).toBe("ready"));
    return row;
  };
  const warm = () => until(() => expect(logs.join("\n")).toContain("public address is WARM"));

  it("warms the address behind a locked door, then only unlocks it on reveal", async () => {
    const row = await ready();
    await warm();
    expect(fake.calls).not.toContain("open");
    expect(row.publicUrls).toEqual([]);
    row.reveal = "open";
    await until(() => expect(row.publicUrls).toHaveLength(1));
    expect(row.publicUrls[0]).toMatch(/^https:\/\/words-1\.trycloudflare\.com\/__open\/[\w-]{20}$/);
    expect(fake.doors.get(handle)).toBe(true);
    expect(tunnels()).toBe(1);
  });

  it("closes: locks first, then removes the tunnel, then everything else", async () => {
    const row = await ready();
    await warm();
    row.reveal = "open";
    await until(() => expect(row.publicUrls).toHaveLength(1));
    const before = fake.calls.length;
    row.reveal = "close";
    await until(() => expect(row.publicUrls.at(-1)).toBeNull());
    await until(() => expect(kept()).toEqual([]));
    const calls = fake.calls.slice(before).filter((c) => /^(lock|tunnel stopped|destroy)$/.test(c));
    expect(calls[0]).toBe("lock");
    expect(calls.indexOf("tunnel stopped")).toBeLessThan(calls.indexOf("destroy"));
    expect(fake.doors.get(handle)).toBe(false);
    expect(fake.containers.size + fake.volumes.size).toBe(0);
  });

  it("says so when a reveal comes before the address is warm, and sends it once it is", async () => {
    reachable = false;
    const row = await ready();
    row.reveal = "open";
    await until(() => expect(logs.join("\n")).toContain("NOT WARM yet. Share your screen"));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(row.publicUrls).toEqual([]);
    reachable = true;
    await until(() => expect(row.publicUrls.at(-1)).toContain("words-1."));
  });

  it("gives a slow new address half an hour before replacing it", async () => {
    reachable = false;
    await ready();
    await new Promise((resolve) => setTimeout(resolve, 300));
    jump(29);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(tunnels()).toBe(1);
    vi.mocked(Date.now).mockRestore();
    jump(31);
    await until(() => expect(tunnels()).toBe(2));
  });

  it("replaces a warm address that died, but not when this computer is offline", async () => {
    const row = await ready();
    await warm();
    row.reveal = "open";
    await until(() => expect(row.publicUrls).toHaveLength(1));
    reachable = online = false;
    await new Promise((resolve) => setTimeout(resolve, 200));
    jump(4);
    await until(() => expect(logs.join("\n")).toContain("it stopped answering"));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(tunnels()).toBe(1);
    online = true;
    vi.mocked(Date.now).mockRestore();
    jump(8);
    await until(() => expect(tunnels()).toBe(2));
    reachable = true;
    await until(() => expect(row.publicUrls.at(-1)).toContain("words-2."));
  });

  it("opens the door again after the link program restarted", async () => {
    const row = await ready();
    await warm();
    row.reveal = "open";
    await until(() => expect(row.publicUrls).toHaveLength(1));
    fake.doors.set(handle, false);
    await until(() => expect(fake.doors.get(handle)).toBe(true));
  });

  it("finishes a close after a restart, even when the site was down", async () => {
    const row = add();
    const first = await launch();
    await until(() => expect(row.status).toBe("ready"));
    await until(() => expect(fake.calls).toContain("workshop"));
    await halt(first);
    row.reveal = "close";
    await launch();
    await until(() => expect(row.publicUrls).toEqual([null]));
    await until(() => expect(kept()).toEqual([]));
  });

  it("confirms a close for a build it no longer has", async () => {
    const row = add({
      files: [
        {
          id: "f",
          name: "a.csv",
          mime: "text/csv",
          data: Buffer.from("x"),
          sha256: "0".repeat(64),
        },
      ],
    });
    await launch();
    await until(() => expect(kept()).toEqual([]));
    await until(() => expect(row.status).toBe("failed"));
    row.reveal = "close";
    await until(() => expect(row.publicUrls).toEqual([null]));
  });

  it("gives the site the new address when the tunnel restarted", async () => {
    const row = add();
    await launch();
    await until(() => expect(row.status).toBe("ready"));
    row.reveal = "open";
    await until(() => expect(row.publicUrls).toHaveLength(1));
    fake.containers.delete(`fw-${handle}-tunnel`);
    await until(() => expect(row.publicUrls).toHaveLength(2));
  });
});

describe("changes to finished demos", () => {
  const second = handleFor("build-2");
  const version = (demo: string) =>
    fake.volumes.get(`fw-${demo}-app-files`)?.get("version")?.toString();

  /** Two clients with finished demos. Each build writes its own name; a change adds its text. */
  async function twoDemos() {
    fake.passCount = 3;
    fake.onBuild = (sandbox) => {
      const work = fake.volumes.get(sandbox.v.work)!;
      const goal = fake.volumes.get(sandbox.v.home)!.get("goal-0/goal.json")!.toString();
      const change = /<owner_change>\\n(.*?)\\n<\/owner_change>/.exec(goal)?.[1];
      const before = work.get("version")?.toString() ?? sandbox.handle;
      work.set("version", Buffer.from(change ? `${before} + ${change}` : before));
      sandbox.finishBuild("passed");
    };
    const one = add();
    const two = add({ id: "build-2" });
    const entry = await launch();
    await until(() => expect([one.status, two.status]).toEqual(["ready", "ready"]));
    await until(() => expect(site.alive).toHaveLength(2));
    return entry;
  }

  it("puts each change in the right client's demo and leaves the other alone", async () => {
    await twoDemos();
    const a = site.change("build-1", "bigger totals");
    await until(() => expect(a.status).toBe("done"));
    expect(version(handle)).toBe(`${handle} + bigger totals`);
    expect(version(second)).toBe(second);
    fake.passCount = 4; // The second change to a demo also tests the first one again.
    const c = site.change("build-1", "add a print button");
    await until(() => expect(c.status).toBe("done"));
    fake.passCount = 3;
    const b = site.change("build-2", "sort by date");
    await until(() => expect(b.status).toBe("done"));
    expect(version(handle)).toBe(`${handle} + bigger totals + add a print button`);
    expect(version(second)).toBe(`${second} + sort by date`);
    expect(c.checks?.map((item) => item.check).join()).toContain("bigger totals");
    expect(b.checks?.map((item) => item.check).join()).not.toContain("bigger totals");
    expect(a.checks).toHaveLength(3);
    expect(a.checks?.at(-1)?.check).toContain("bigger totals");
    // The copies are gone; only the two demos are left.
    await until(() => expect(kept().sort()).toEqual([handle, second].sort()));
  });

  it("keeps the old version live when the change does not pass", async () => {
    await twoDemos();
    fake.onCheck = () => fake.verdict([true, true, false]);
    const change = site.change("build-1", "make it fly");
    await until(() => expect(change.status).toBe("failed"));
    expect(version(handle)).toBe(handle);
    expect(fake.containers.get(`fw-${handle}-app`)?.running).toBe(true);
  });

  it("puts the old version back when the new one will not start in the live place", async () => {
    await twoDemos();
    vi.spyOn(Runner.prototype as never, "startAndWait" as never).mockImplementation((async (
      sandbox: FakeSandbox,
    ) => {
      await sandbox.snapshotApp();
      await sandbox.startApp();
      return !(sandbox.handle === handle && version(handle)?.includes("+"));
    }) as never);
    const change = site.change("build-1", "breaks when live");
    await until(() => expect(change.status).toBe("failed"));
    expect(version(handle)).toBe(handle);
  });

  it("finishes a change after the runner restarts, without doing it twice", async () => {
    const entry = await twoDemos();
    const usual = fake.onBuild;
    let started = 0;
    fake.onBuild = (sandbox, round) => {
      started++;
      setTimeout(() => usual(sandbox, round), 150);
    };
    const change = site.change("build-2", "new title");
    await until(() => expect(started).toBe(1));
    await halt(entry);
    await launch();
    await until(() => expect(change.status).toBe("done"));
    expect(started).toBe(1);
    expect(version(second)).toBe(`${second} + new title`);
  });

  it("drops the change when its demo is closed", async () => {
    await twoDemos();
    fake.onBuild = () => undefined;
    const change = site.change("build-1", "too late");
    await until(() => expect(change.status).toBe("working"));
    site.rows.get("build-1")!.reveal = "close";
    await until(() => expect(kept()).toEqual([second]));
    expect(version(second)).toBe(second);
  });

  it("tells the site which demos really answer", async () => {
    await twoDemos();
    expect(site.alive.every((demo) => demo.ok)).toBe(true);
  });
});

describe("the parts library", () => {
  const part = (name: string, text: string) => ({
    name,
    solves: "Finding who is late",
    how: "Give it rows",
    files: [{ path: "index.js", text }],
  });

  it("keeps clean parts, drops any holding the client's data, and saves the cost", async () => {
    fake.parts = {
      parts: [part("Late list", "export const late = 1"), part("Leaky", `// ${SECRET_TEXT}`)],
      used: ["p1"],
    };
    vi.spyOn(FakeSandbox.prototype, "get").mockImplementation(async function (
      this: FakeSandbox,
      volume,
      mountAt,
      file,
    ) {
      if (file.startsWith("session/source/")) return Buffer.from(`name\n${SECRET_TEXT},12`);
      return this.fake.volumes.get(volume)?.get(file) ?? null;
    });
    const row = add();
    await launch();
    await until(() => expect(row.status).toBe("ready"));
    await until(() => expect(site.learned).toHaveLength(1));
    expect(site.learned[0]).toMatchObject({ buildId: "build-1", used: ["p1"] });
    expect(site.learned[0]?.parts.map((item) => item.name)).toEqual(["Late list"]);
  });

  it("keeps no parts when it cannot compare them with every file", async () => {
    fake.parts = { parts: [part("Late list", "export const late = 1")], used: [] };
    add();
    await launch();
    await until(() => expect(site.learned).toHaveLength(1));
    expect(site.learned[0]?.parts).toEqual([]);
  });

  it("gives approved parts to a new build", async () => {
    site.library = [{ id: "p1", ...part("Late list", "export const late = 1") }];
    let seen: string[] = [];
    fake.onBuild = (sandbox) => {
      seen = [...fake.volumes.get(sandbox.v.work)!.keys()];
      sandbox.finishBuild("passed");
    };
    const row = add();
    await launch();
    await until(() => expect(row.status).toBe("ready"));
    expect(seen).toEqual(expect.arrayContaining(["library/index.json", "library/1/index.js"]));
  });
});
