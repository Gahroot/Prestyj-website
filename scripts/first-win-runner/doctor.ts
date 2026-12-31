import { createServer } from "node:net";
import { statfs } from "node:fs/promises";
import type { Config } from "./config";
import { docker } from "./docker";
import { outside } from "./outside";
import { EZCODER_VERSION, IMAGES, LABEL, Sandbox } from "./sandbox";

export interface Finding {
  name: string;
  ok: boolean;
  detail: string;
  /** Not required, but the owner should know. */
  warning?: boolean;
}

const DOCTOR_HANDLE = "d0c70d0c70d0";

async function site(config: Config): Promise<Finding> {
  const name = "The website answers and knows this runner's token";
  try {
    // Asks for link requests: this never claims a build.
    const response = await fetch(`${config.siteUrl}/api/first-win/runner/reveals`, {
      method: "POST",
      redirect: "error",
      headers: {
        authorization: `Bearer ${config.runnerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ runnerId: config.runnerId }),
      signal: AbortSignal.timeout(20_000),
    });
    const detail =
      response.status === 401
        ? "The token is not the same as FIRST_WIN_RUNNER_TOKEN on the site."
        : response.status === 404
          ? "The site has no First Win pages yet. Deploy it first."
          : `The site answered ${response.status}.`;
    return { name, ok: response.ok, detail };
  } catch {
    return {
      name,
      ok: false,
      detail: "The site could not be reached. Check FIRST_WIN_SITE_URL and the internet.",
    };
  }
}

async function modelKey(config: Config): Promise<Finding[]> {
  return Promise.all(
    [...new Set([config.buildModel, config.checkModel])].map(async (model) => {
      const name = `The model key can use ${model}`;
      try {
        // Looking a model up is free.
        const response = await fetch(
          `https://api.anthropic.com/v1/models/${encodeURIComponent(model)}`,
          {
            headers: { "x-api-key": config.modelKey, "anthropic-version": "2023-06-01" },
            signal: AbortSignal.timeout(20_000),
          },
        );
        return {
          name,
          ok: response.ok,
          detail: response.ok ? "Yes." : `The model API answered ${response.status}.`,
        };
      } catch {
        return { name, ok: false, detail: "The model API could not be reached." };
      }
    }),
  );
}

/** Starts the real, locked-down containers and looks at what they can and cannot do. */
async function sandboxChecks(config: Config): Promise<Finding[]> {
  const sandbox = new Sandbox(DOCTOR_HANDLE, config);
  const findings: Finding[] = [];
  const add = (name: string, ok: boolean, good: string, bad: string) =>
    findings.push({ name, ok, detail: ok ? good : bad });
  try {
    await sandbox.destroy();
    await sandbox.volume(sandbox.v.work);
    await sandbox.volume(sandbox.v.home);
    await sandbox.startGateway("build");
    const probe = `
      const { readFileSync } = require("node:fs");
      const read = (f) => { try { return readFileSync(f, "utf8").trim(); } catch { return ""; } };
      const get = (u) => fetch(u, { signal: AbortSignal.timeout(6000) }).then((r) => r.status, () => 0);
      (async () => {
        let gateway = 0;
        for (let i = 0; i < 20 && gateway !== 200; i++) gateway = await get("http://gateway:8080/healthz") || (await new Promise((r) => setTimeout(r, 500)), 0);
        const status = read("/proc/self/status");
        console.log(JSON.stringify({
          gateway, npm: await get("http://gateway:8080/npm/is-number"), internet: await get("https://example.com"), ip: await get("http://1.1.1.1"),
          other: await get("http://gateway:8080/other"),
          memory: read("/sys/fs/cgroup/memory.max"), pids: read("/sys/fs/cgroup/pids.max"), cpu: read("/sys/fs/cgroup/cpu.max"),
          uid: process.getuid(), caps: /CapEff:\\s*(\\w+)/.exec(status)?.[1], nnp: /NoNewPrivs:\\s*(\\d)/.exec(status)?.[1],
          key: Object.keys(process.env).includes("ANTHROPIC_API_KEY"),
        }));
      })();`;
    const result = await docker(
      ["run", "--rm", ...sandbox.buildArgs("/home/node/none", 60), "node", "-e", probe],
      { timeoutMs: 120_000 },
    );
    if (result.code !== 0) {
      add(
        "The build container starts",
        false,
        "",
        "It did not start. On Linux this usually means the memory, CPU or process limits are not available: see “Turn on limits” in README.md.",
      );
      return findings;
    }
    const seen = JSON.parse(result.stdout.toString("utf8")) as Record<string, unknown>;
    add("The build container starts", true, "Yes.", "");
    add(
      "It can reach the gateway, and npm through it",
      seen.gateway === 200 && seen.npm === 200,
      "Yes.",
      "It cannot. Check that this machine can reach registry.npmjs.org.",
    );
    add(
      "It cannot reach the internet",
      seen.internet === 0 && seen.ip === 0 && seen.other === 403,
      "Blocked.",
      "It CAN. Do not run builds on this machine.",
    );
    add(
      "The model key is not inside it",
      seen.key === false,
      "Not there.",
      "It is there. Do not run builds.",
    );
    add(
      "It runs without special rights",
      seen.uid === 1000 && /^0+$/.test(String(seen.caps)) && seen.nnp === "1",
      "Correct.",
      "It has more rights than it should.",
    );
    add(
      "Memory, CPU and process limits are applied",
      Number(seen.memory) === config.buildMemoryMb * 1024 * 1024 &&
        Number(seen.pids) === 512 &&
        /^\d+ \d+$/.test(String(seen.cpu)),
      "Applied.",
      "Docker ignored at least one limit: see “Turn on limits” in README.md.",
    );
  } catch {
    add(
      "The build container starts",
      false,
      "",
      "Docker could not set it up. Run: docker version, then the setup command again.",
    );
  } finally {
    await sandbox.destroy().catch(() => undefined);
  }
  return findings;
}

async function address(config: Config): Promise<Finding> {
  const name = `The private link address ${config.bindAddress} belongs to this machine`;
  const ok = await new Promise<boolean>((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(0, config.bindAddress, () => server.close(() => resolve(true)));
  });
  return {
    name,
    ok,
    detail: ok
      ? "Yes."
      : "It does not. Check FIRST_WIN_BIND_ADDRESS (for Tailscale: tailscale ip -4).",
  };
}

export async function doctor(config: Config): Promise<Finding[]> {
  const findings: Finding[] = [];
  const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
  findings.push({
    name: "Node 22.12 or newer",
    ok: major > 22 || (major === 22 && minor >= 12),
    detail: `This is ${process.versions.node}.`,
  });
  findings.push(await site(config), ...(await modelKey(config)), await address(config));
  const seesOutside = await outside.online();
  findings.push({
    name: "It can check public links from outside",
    ok: seesOutside,
    detail: seesOutside
      ? "Yes."
      : "It cannot ask the name servers 1.1.1.1 and 8.8.8.8 (port 53). Without that, no public link is ever called warm.",
  });
  if (config.bindAddress === "0.0.0.0") {
    findings.push({
      name: "The private link is private",
      ok: false,
      detail: "0.0.0.0 opens it to every network. Use 127.0.0.1 or the Tailscale address.",
    });
  }

  const version = await docker(["version", "-f", "{{.Server.Version}}"]).catch(() => null);
  if (!version || version.code !== 0) {
    findings.push({
      name: "Docker is running",
      ok: false,
      detail: "Docker does not answer. Start it, then run doctor again.",
    });
    return findings;
  }
  const server = version.stdout.toString("utf8").trim();
  findings.push({
    name: "Docker is running, version 28 or newer",
    ok: Number(server.split(".")[0]) >= 28,
    detail: `This is ${server}.`,
  });
  if (process.platform === "linux") {
    const rootless = (await docker(["info", "-f", "{{.SecurityOptions}}"])).stdout
      .toString("utf8")
      .includes("rootless");
    findings.push({
      name: "Docker runs without root (rootless)",
      ok: rootless,
      warning: true,
      detail: rootless ? "Yes." : "No. It works, but rootless is safer: see README.md.",
    });
  }
  const space = await statfs(config.stateDir).catch(() => null);
  if (space) {
    const gb = Math.floor((space.bavail * space.bsize) / 1024 ** 3);
    findings.push({ name: "At least 20 GB of free disk", ok: gb >= 20, detail: `${gb} GB free.` });
  }
  let images = true;
  for (const image of Object.values(IMAGES)) {
    const ok = (await docker(["image", "inspect", image])).code === 0;
    if (!ok) images = false;
    findings.push({
      name: `Image ${image}`,
      ok,
      detail: ok ? "Ready." : "Missing. Run the setup command.",
    });
  }
  if (images) {
    const installed = await docker([
      "run",
      "--rm",
      "--network=none",
      "--label",
      `${LABEL}=1`,
      IMAGES.builder,
      "ezcoder",
      "--version",
    ]);
    const text = installed.stdout.toString("utf8");
    findings.push({
      name: `EZ Coder ${EZCODER_VERSION} is in the build image`,
      ok: text.includes(EZCODER_VERSION),
      detail: text.includes(EZCODER_VERSION) ? "Yes." : "No. Run the setup command again.",
    });
    findings.push(...(await sandboxChecks(config)));
  }
  return findings;
}
