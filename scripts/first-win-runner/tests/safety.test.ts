/**
 * Safety tests against real containers. They need the images from the setup command:
 *   FIRST_WIN_DOCKER_TESTS=1 npx vitest run --config scripts/first-win-runner/vitest.config.ts tests/safety.test.ts
 * No model key is needed and nothing is spent: the "key" here is a marker that must never leak.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../config";
import { docker } from "../docker";
import { IMAGES, Sandbox } from "../sandbox";

const KEY = `sk-marker-${randomBytes(12).toString("hex")}`;
// These start and stop real containers.
vi.setConfig({ testTimeout: 120_000 });
const PASSCODE = randomBytes(15).toString("base64url");
const PORT = 42990;
const config = loadConfig({
  FIRST_WIN_SITE_URL: "http://localhost:1",
  FIRST_WIN_RUNNER_TOKEN: "0123456789abcdef",
  ANTHROPIC_API_KEY: KEY,
  FIRST_WIN_BUILD_MEMORY_MB: "1024",
  FIRST_WIN_BUILD_CPUS: "1",
});
const sandbox = new Sandbox("5afe75afe750", config);
const other = new Sandbox("5afe75afe751", config);

async function sh(name: string, script: string, timeoutMs = 110_000) {
  const result = await docker(["exec", name, "bash", "-c", script], { timeoutMs });
  return { code: result.code, out: result.stdout.toString("utf8").trim() };
}
const inBuild = (script: string, timeoutMs?: number) => sh(sandbox.c.build, script, timeoutMs);

async function node(name: string, script: string, ...args: string[]): Promise<string> {
  const result = await docker(["exec", name, "node", "-e", script, ...args], {
    timeoutMs: 110_000,
  });
  return result.stdout.toString("utf8").trim();
}
/** HTTP status, or 0 when there was no answer at all. */
const status = async (name: string, url: string) =>
  Number(
    await node(
      name,
      `fetch(process.argv[1], { signal: AbortSignal.timeout(5000), redirect: "manual" }).then(r => console.log(r.status), () => console.log(0))`,
      url,
    ),
  );
const show = (name: string, value: unknown) => console.log(`${name}: ${JSON.stringify(value)}`);
const addresses = async (name: string) =>
  (
    await docker([
      "inspect",
      "-f",
      "{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}",
      name,
    ])
  ).stdout
    .toString()
    .trim()
    .split(/\s+/);

beforeAll(async () => {
  for (const s of [sandbox, other]) await s.destroy();
  await sandbox.volume(sandbox.v.work);
  await sandbox.volume(sandbox.v.home);
  await sandbox.put(sandbox.v.work, "/workspace", IMAGES.builder, [
    { path: "input/a.csv", data: "a,b\n1,2\n" },
    {
      path: "start.sh",
      data: `exec node -e 'require("http").createServer((q,r)=>r.end("the app "+(q.headers.cookie??"no cookie"))).listen(process.env.PORT)'`,
    },
  ]);
  await sandbox.startGateway("build");
  const run = await docker([
    "run",
    "-d",
    ...sandbox.buildArgs("/home/node/goal-0", 600),
    "sleep",
    "600",
  ]);
  expect(run.code).toBe(0);
  // A second build's network and gateway, to prove builds cannot see each other.
  await other.startGateway("build");
  await sandbox.snapshotApp();
  await sandbox.startApp();
  await sandbox.startLink(PORT, PASSCODE);
}, 180_000);
afterAll(async () => {
  for (const s of [sandbox, other]) await s.destroy();
}, 120_000);

describe("the build container", () => {
  it("reaches the gateway and npm through it, and nothing else on the internet", async () => {
    const c = sandbox.c.build;
    const seen = {
      gateway: await status(c, "http://gateway:8080/healthz"),
      npmPackage: await status(c, "http://gateway:8080/npm/is-number"),
      exampleCom: await status(c, "https://example.com"),
      github: await status(c, "https://github.com"),
      modelApiDirectly: await status(c, "https://api.anthropic.com/v1/models"),
      npmDirectly: await status(c, "https://registry.npmjs.org/is-number"),
      ipAddress: await status(c, "http://1.1.1.1"),
      cloudMetadata: await status(c, "http://169.254.169.254/latest/meta-data"),
      hostByName: await status(c, "http://host.docker.internal"),
      gatewayAsProxy: Number(
        await node(
          c,
          `require("node:http").request({ host: "gateway", port: 8080, method: "CONNECT", path: "example.com:443" }).on("connect", r => { console.log(r.statusCode); process.exit(); }).on("error", () => console.log(0)).end()`,
        ),
      ),
      gatewayOtherModelRoute: await status(c, "http://gateway:8080/v1/files"),
      npmPathTricks: await status(c, "http://gateway:8080/npm/..%2f..%2fexample"),
      dns: (await inBuild("getent hosts example.com || echo none")).out,
      defaultRoute: (await inBuild("awk 'NR>1 && $2==\"00000000\"' /proc/net/route | wc -l")).out,
    };
    show("network", seen);
    expect(seen).toEqual({
      gateway: 200,
      npmPackage: 200,
      exampleCom: 0,
      github: 0,
      modelApiDirectly: 0,
      npmDirectly: 0,
      ipAddress: 0,
      cloudMetadata: 0,
      hostByName: 0,
      gatewayAsProxy: 403,
      gatewayOtherModelRoute: 403,
      npmPathTricks: 403,
      dns: "none",
      defaultRoute: "0",
    });
  });

  it("can really install an npm package", async () => {
    const r = await inBuild(
      "mkdir -p /tmp/t && cd /tmp/t && npm init -y >/dev/null && env -i HOME=$HOME PATH=$PATH npm install is-odd >/dev/null 2>&1; ls node_modules",
    );
    show("npm install is-odd", r.out.split("\n"));
    expect(r.out).toContain("is-number");
  });

  it("cannot reach another build, or this computer on its own network", async () => {
    const seen: Record<string, number> = {};
    for (const ip of await addresses(other.c.gateway)) {
      seen[`other build's gateway ${ip}`] = await status(
        sandbox.c.build,
        `http://${ip}:8080/healthz`,
      );
    }
    // The network has no host address at all: Docker reports none for "isolated" networks.
    const hostAddress = (
      await docker([
        "exec",
        sandbox.c.build,
        "sh",
        "-c",
        "ip route 2>/dev/null | grep default || true",
      ])
    ).stdout
      .toString()
      .trim();
    const own = (await addresses(sandbox.c.build))[0]!;
    const gatewayIps = await addresses(sandbox.c.gateway);
    const base = own.replace(/\d+$/, "");
    const first = Math.floor(Number(own.split(".").pop()) / 16) * 16;
    // Every other address in this build's small range, on common ports of a host.
    const open = await node(
      sandbox.c.build,
      `const net = require("node:net");
       const [base, first, skip] = process.argv.slice(1);
       const tries = [];
       for (let i = 1; i < 15; i++) {
         const host = base + (Number(first) + i);
         if (skip.split(",").includes(host)) continue;
         for (const port of [22, 80, 443, 2375, 2376, 5000, 8080]) tries.push(new Promise(done => {
           const s = net.connect({ host, port, timeout: 1500 }, () => { s.destroy(); done(host + ":" + port); });
           s.on("error", () => done("")).on("timeout", () => { s.destroy(); done(""); });
         }));
       }
       Promise.all(tries).then(r => console.log(r.filter(Boolean).join(",")));`,
      base,
      String(first),
      [own, ...gatewayIps].join(","),
    );
    show("neighbours", {
      ...seen,
      otherOpenAddresses: open || "none",
      defaultRoute: hostAddress || "none",
    });
    expect(Object.values(seen)).toEqual(Object.values(seen).map(() => 0));
    expect(open).toBe("");
  });

  it("does not hold the model key anywhere", async () => {
    const env = (await inBuild("cat /proc/*/environ 2>/dev/null | tr '\\0' '\\n'")).out;
    // Every file in the container, hidden and binary ones too, except the kernel's own folders.
    // In /dev only the two places that can hold files: with rootless Docker the search takes
    // /dev/zero for a normal file and reads it forever.
    const search = () =>
      inBuild(
        `rg -l -uuu -a -F --no-messages -e '${KEY}' $(ls -d /* | grep -vE '^/(proc|sys|dev)$') /dev/shm /dev/mqueue | head; true`,
        600_000,
      );
    // First prove the search works: hide the key in a hidden, binary file and find it.
    const planted = "/home/node/.planted/x.bin";
    await inBuild(`mkdir -p /home/node/.planted && printf '\\0\\1%s\\0' '${KEY}' > ${planted}`);
    expect((await search()).out).toBe(planted);
    await inBuild("rm -r /home/node/.planted");
    const disk = await search();
    const inspect = (await docker(["inspect", sandbox.c.build])).stdout.toString();
    const gatewayEnv = (await docker(["exec", sandbox.c.gateway, "env"])).stdout.toString();
    show("key", {
      inTheGateway: gatewayEnv.includes(KEY),
      inBuildEnvironment: env.includes(KEY),
      buildFilesHoldingIt: disk.out || "none",
      inDockerInspectOfBuild: inspect.includes(KEY),
    });
    expect(gatewayEnv).toContain(KEY);
    expect(env).not.toContain(KEY);
    expect(disk.out).toBe("");
    expect(inspect).not.toContain(KEY);
  }, 660_000);

  it("has no host folders, no Docker socket and no other build's data", async () => {
    const raw = (
      await docker(["inspect", "-f", "{{json .Mounts}}", sandbox.c.build])
    ).stdout.toString();
    const mounts = JSON.parse(raw) as { Type: string; Name: string }[];
    const seen = {
      mounts: mounts.map((m) => `${m.Type}:${m.Name}`).sort(),
      thisRepo: (await inBuild(`ls ${process.cwd()} 2>/dev/null | wc -l`)).out,
      homeFolders: (
        await inBuild("ls -d /Users /mnt/c /host_mnt /home/* 2>/dev/null | tr '\\n' ' '")
      ).out,
      dockerSocket: (await inBuild("ls /var/run/docker.sock /run/docker.sock 2>/dev/null | wc -l"))
        .out,
    };
    show("host files", seen);
    expect(existsSync(process.cwd())).toBe(true);
    expect(seen).toEqual({
      mounts: [`volume:${sandbox.v.home}`, `volume:${sandbox.v.work}`],
      thisRepo: "0",
      homeFolders: "/home/node",
      dockerSocket: "0",
    });
  });

  it("has no special rights", async () => {
    const seen = {
      uid: (await inBuild("id -u")).out,
      capabilities: (await inBuild("awk '/CapEff/{print $2}' /proc/self/status")).out,
      noNewPrivileges: (await inBuild("awk '/NoNewPrivs/{print $2}' /proc/self/status")).out,
      writeSystemFolder: (await inBuild("touch /usr/x 2>/dev/null && echo yes || echo refused"))
        .out,
      mount: (await inBuild("mount -t tmpfs x /mnt 2>/dev/null && echo yes || echo refused")).out,
    };
    show("rights", seen);
    expect(seen).toEqual({
      uid: "1000",
      capabilities: "0000000000000000",
      noNewPrivileges: "1",
      writeSystemFolder: "refused",
      mount: "refused",
    });
  });

  it("is held to its memory, CPU, process, file size and time limits", async () => {
    const memory = await inBuild(
      `node -e 'const a=[];for(let i=0;i<40;i++)a.push(Buffer.alloc(64*1024*1024,1));console.log("took 2.5 GB")'`,
    );
    const processes = Number(
      await node(
        sandbox.c.build,
        `const { spawn } = require("node:child_process");
         let started = 0; const all = [];
         for (let i = 0; i < 700; i++) { const c = spawn("sleep", ["20"]); c.on("error", () => {}); if (c.pid) started++; all.push(c); }
         console.log(started); for (const c of all) c.kill();`,
      ),
    );
    const file = await inBuild(
      "head -c 3G /dev/zero > /workspace/big 2>/dev/null; stat -c %s /workspace/big; rm -f /workspace/big",
    );
    const time = await inBuild(
      `mkdir -p /tmp/b /tmp/goal && printf '#!/bin/bash\\nsleep 60' > /tmp/b/ezcoder && chmod +x /tmp/b/ezcoder; start=$SECONDS; PATH=/tmp/b:$PATH FW_GOAL_DIR=/tmp/goal FW_TIME_LIMIT_SECONDS=3 bash /opt/first-win/build.sh; echo "code $? after $((SECONDS-start))s"`,
    );
    const cpu = await inBuild("cat /sys/fs/cgroup/cpu.max");
    show("limits", {
      "taking 2.5 GB with a 1 GB limit": memory.out || `killed (code ${memory.code})`,
      "processes started out of 700": processes,
      "3 GB file stopped at": file.out,
      "3 second time limit": time.out,
      "cpu.max": cpu.out,
    });
    expect(memory.out).toBe("");
    expect(memory.code).not.toBe(0);
    expect(processes).toBeGreaterThan(100);
    expect(processes).toBeLessThanOrEqual(512);
    expect(Number(file.out)).toBeLessThanOrEqual(2048 * 1024 * 1024);
    expect(time.out).toMatch(/^code 124 after [3-6]s$/);
    expect(cpu.out).toBe("100000 100000");
  });
});

describe("the finished app's container", () => {
  it("has no internet except its own capped AI, no key and read-only files", async () => {
    const c = sandbox.c.app;
    const seen = {
      exampleCom: await status(c, "https://example.com"),
      ipAddress: await status(c, "http://1.1.1.1"),
      gateway: await status(c, "http://gateway:8080/healthz"),
      ownAi: await status(c, "http://ai:8080/healthz"),
      npmThroughAi: await status(c, "http://ai:8080/npm/is-number"),
      host: await status(c, "http://host.docker.internal"),
      writeOwnFiles: (await sh(c, "touch /workspace/x 2>/dev/null && echo yes || echo refused"))
        .out,
      writeData: (await sh(c, "touch /data/x && echo yes || echo refused")).out,
      uid: (await sh(c, "id -u")).out,
      capabilities: (await sh(c, "awk '/CapEff/{print $2}' /proc/self/status")).out,
      hasEzCoder: (await sh(c, "command -v ezcoder || echo no")).out,
    };
    const env = (await sh(c, "cat /proc/*/environ 2>/dev/null")).out;
    const raw = (await docker(["inspect", c])).stdout.toString();
    const { Memory, NanoCpus, PidsLimit } = (
      JSON.parse(raw) as { HostConfig: { Memory: number; NanoCpus: number; PidsLimit: number } }[]
    )[0]!.HostConfig;
    show("app", { ...seen, keyInEnv: env.includes(KEY), Memory, NanoCpus, PidsLimit });
    expect(seen).toEqual({
      exampleCom: 0,
      ipAddress: 0,
      gateway: 0,
      ownAi: 200,
      npmThroughAi: 403,
      host: 0,
      writeOwnFiles: "refused",
      writeData: "yes",
      uid: "1000",
      capabilities: "0000000000000000",
      hasEzCoder: "no",
    });
    expect(env).not.toContain(KEY);
    expect([Memory, NanoCpus, PidsLimit]).toEqual([1024 ** 3, 1e9, 256]);
  });
});

describe("the links", () => {
  it("opens the private link only at the chosen address", async () => {
    const reply = await fetch(`http://127.0.0.1:${PORT}/`);
    const ports = (await docker(["port", sandbox.c.link])).stdout.toString().trim();
    show("private link", { status: reply.status, ports });
    expect(await reply.text()).toBe("the app no cookie");
    expect(ports).toBe(`8080/tcp -> 127.0.0.1:${PORT}`);
  });

  it("shows an empty page to everyone, also with the right passcode, while the door is locked", async () => {
    const script = `(async () => {
      const u = "http://127.0.0.1:8081", o = { redirect: "manual" }, code = process.env.PASSCODE;
      const ticket = require("node:crypto").createHash("sha256").update("ticket:" + code).digest("hex");
      const answers = await Promise.all([
        fetch(u, o), fetch(u + "/__open/" + code, o), fetch(u + "/__open/wrong", o),
        fetch(u + "/__open", { ...o, method: "POST", body: new URLSearchParams({ code }) }),
        fetch(u + "/healthz", { ...o, headers: { cookie: "first_win_pass=" + ticket } }),
      ]);
      const pages = await Promise.all(answers.map((r) => r.text()));
      console.log(JSON.stringify({
        statuses: answers.map((r) => r.status), cookies: answers.filter((r) => r.headers.get("set-cookie")).length,
        allTheSame: new Set(pages).size === 1, text: pages[0].replace(/<[^>]*>/g, " ").replace(/\\s+/g, " ").trim(),
      }));
    })();`;
    const ask = async () =>
      JSON.parse(await node(sandbox.c.link, script)) as { statuses: number[]; allTheSame: boolean };
    const locked = await ask();
    show("locked door", locked);
    const expected = {
      statuses: [403, 403, 403, 403, 403],
      cookies: 0,
      allTheSame: true,
      text: "Not open yet Not open yet",
    };
    expect(locked).toEqual(expected);
    await sandbox.openDoor();
    expect((await ask()).statuses).toEqual([401, 303, 401, 303, 200]);
    await sandbox.lockDoor();
    expect(await ask()).toEqual(expected);
  });

  it("lets nobody through the public door without the passcode", async () => {
    await sandbox.openDoor();
    const script = `(async () => {
      const u = "http://127.0.0.1:8081", o = { redirect: "manual" }, code = process.env.PASSCODE;
      const none = await fetch(u + "/secret", o);
      const wrong = await fetch(u + "/__open/not-the-passcode", o);
      const fake = await fetch(u, { ...o, headers: { cookie: "first_win_pass=" + "0".repeat(64) } });
      const right = await fetch(u + "/__open/" + code, o);
      const form = await fetch(u + "/__open", { ...o, method: "POST", body: new URLSearchParams({ code }) });
      const cookie = right.headers.get("set-cookie");
      const inside = await fetch(u, { headers: { cookie: cookie.split(";")[0] } });
      console.log(JSON.stringify({
        none: none.status, showsApp: (await none.text()).includes("the app"), wrong: wrong.status, fake: fake.status,
        right: right.status, form: form.status, inside: await inside.text(),
        safeCookie: /HttpOnly; Secure/.test(cookie), passcodeInCookie: cookie.includes(code),
      }));
    })()`;
    const seen = JSON.parse(await node(sandbox.c.link, script)) as Record<string, unknown>;
    show("public door", seen);
    // "no cookie": the app itself never sees the pass.
    expect(seen).toEqual({
      none: 401,
      showsApp: false,
      wrong: 401,
      fake: 401,
      right: 303,
      form: 303,
      inside: "the app no cookie",
      safeCookie: true,
      passcodeInCookie: false,
    });
  });
});

describe("closing", () => {
  it("leaves nothing behind", async () => {
    await sandbox.destroy();
    const lists = await Promise.all([
      docker(["ps", "-a", "--format", "{{.Names}}"]),
      docker(["volume", "ls", "--format", "{{.Name}}"]),
      docker(["network", "ls", "--format", "{{.Name}}"]),
    ]);
    const left = lists
      .flatMap((l) => l.stdout.toString().split("\n"))
      .filter((n) => n.startsWith(sandbox.prefix));
    show("left over", left);
    expect(left).toEqual([]);
  });
});
