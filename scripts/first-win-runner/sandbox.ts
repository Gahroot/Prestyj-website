import { createHash, randomInt } from "node:crypto";
import path from "node:path";
import type { Learned } from "./api";
import type { Config } from "./config";
import { docker, dockerOk } from "./docker";
import { RunnerError } from "./log";
import { READ_PARTS } from "./parts";
import { tar } from "./tar";

export const IMAGES = {
  app: "first-win-app:1",
  builder: "first-win-builder:1",
  checker: "first-win-checker:1",
  sidecar: "first-win-sidecar:1",
  tunnel: "cloudflare/cloudflared:2026.12.2",
} as const;
export const EZCODER_VERSION = "6.10.0";
/** Not plain "app": browsers insist on https for that name, because .app is an https-only ending. */
export const APP_HOST = "first-win.test";
export const LABEL = "first-win-runner";

/** Short id used in every Docker name and log line, so no prospect detail appears in either. */
export const handleFor = (buildId: string): string =>
  createHash("sha256").update(buildId).digest("hex").slice(0, 12);

export type GatewayKind = "build" | "check" | "app";
export interface Usage {
  requests: number;
  refused: number;
  usd: number;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  budgetReached: boolean;
}
export interface CheckerOutput {
  text: string;
  error: string;
  browserCalls: number;
  shots: { name: string; data: Buffer }[];
}
export type ContainerState = { running: boolean; exitCode: number } | null;

/**
 * Everything Docker for one build. Nothing is mounted from this computer: a build's files live in
 * Docker volumes made for it alone. That also works the same on rootless Linux and on a Mac.
 *
 * Networks: `inside` and `testing` and `app` are internal (no way out, not even to this computer);
 * `outside` is an ordinary network that only our own gateway and link programs, and the tunnel, join.
 */
export class Sandbox {
  readonly prefix: string;
  readonly c: Record<
    "gateway" | "build" | "checkGateway" | "check" | "appGateway" | "app" | "link" | "tunnel",
    string
  >;
  readonly n: Record<"outside" | "inside" | "testing" | "app", string>;
  readonly v: Record<
    | "work"
    | "home"
    | "gateway"
    | "checkGateway"
    | "check"
    | "appGateway"
    | "app"
    | "data"
    | "previous",
    string
  >;

  constructor(
    readonly handle: string,
    private readonly config: Config,
  ) {
    if (!/^[0-9a-f]{12}$/.test(handle)) throw new RunnerError("bad build handle");
    const p = (this.prefix = `fw-${handle}`);
    this.c = {
      gateway: `${p}-gateway`,
      build: `${p}-build`,
      checkGateway: `${p}-check-gateway`,
      check: `${p}-check`,
      appGateway: `${p}-app-gateway`,
      app: `${p}-app`,
      link: `${p}-link`,
      tunnel: `${p}-tunnel`,
    };
    this.n = {
      outside: `${p}-outside`,
      inside: `${p}-inside`,
      testing: `${p}-testing`,
      app: `${p}-appnet`,
    };
    this.v = {
      work: `${p}-work`,
      home: `${p}-home`,
      gateway: `${p}-gateway-usage`,
      checkGateway: `${p}-check-gateway-usage`,
      check: `${p}-check-home`,
      appGateway: `${p}-app-gateway-usage`,
      app: `${p}-app-files`,
      data: `${p}-app-data`,
      previous: `${p}-previous`,
    };
  }

  private get labels(): string[] {
    return ["--label", `${LABEL}=1`, "--label", `${LABEL}.build=${this.handle}`];
  }

  /** The lock-down shared by every container here. */
  hardening(limits: { memoryMb: number; cpus: number; pids: number; fileMb: number }): string[] {
    return [
      ...this.labels,
      "--user=1000:1000",
      "--cap-drop=ALL",
      "--security-opt=no-new-privileges",
      "--read-only",
      "--tmpfs=/tmp:rw,exec,nosuid,nodev,size=1g,mode=1777",
      "--init",
      "--ipc=private",
      `--memory=${limits.memoryMb}m`,
      `--memory-swap=${limits.memoryMb}m`,
      `--cpus=${limits.cpus}`,
      `--pids-limit=${limits.pids}`,
      `--ulimit=fsize=${limits.fileMb * 1024 * 1024}`,
      "--ulimit=nofile=16384",
      "--ulimit=core=0",
      // Container output can quote prospect data, so Docker keeps none of it.
      "--log-driver=none",
    ];
  }

  async state(name: string): Promise<ContainerState> {
    const result = await docker([
      "inspect",
      "--type=container",
      "-f",
      "{{.State.Running}} {{.State.ExitCode}}",
      name,
    ]);
    if (result.code !== 0) {
      if (/no such/i.test(result.stderr)) return null;
      throw new RunnerError("docker inspect failed");
    }
    const [running, exitCode] = result.stdout.toString("utf8").trim().split(" ");
    return { running: running === "true", exitCode: Number(exitCode) };
  }

  async network(name: string, internal: boolean): Promise<void> {
    if ((await docker(["network", "inspect", name])).code === 0) return;
    // Small address ranges of our own, because Docker's default pool only fits about 30 networks.
    for (let attempt = 0; attempt < 20; attempt++) {
      const subnet = `${this.config.subnet}.${randomInt(256)}.${randomInt(16) * 16}/28`;
      const result = await docker([
        "network",
        "create",
        ...this.labels,
        `--subnet=${subnet}`,
        // "isolated" also removes this computer's own address from the network.
        ...(internal
          ? ["--internal", "-o", "com.docker.network.bridge.gateway_mode_ipv4=isolated"]
          : []),
        name,
      ]);
      if (result.code === 0) return;
      if (/already exists/i.test(result.stderr)) return;
      if (!/overlap/i.test(result.stderr)) break;
    }
    throw new RunnerError("docker network create failed");
  }

  async volume(name: string): Promise<void> {
    await dockerOk(["volume", "create", ...this.labels, name]);
  }

  /** Puts files into a volume, unpacked by an unprivileged container with no network. */
  async put(
    volume: string,
    mountAt: string,
    image: string,
    files: { path: string; data: Buffer | string }[],
  ): Promise<void> {
    await dockerOk(
      [
        "run",
        "--rm",
        "-i",
        "--network=none",
        ...this.hardening({ memoryMb: 256, cpus: 1, pids: 32, fileMb: 64 }),
        "-v",
        `${volume}:${mountAt}`,
        "--entrypoint=tar",
        image,
        "-x",
        "-C",
        mountAt,
        "-f",
        "-",
      ],
      { input: tar(files) },
    );
  }

  /** Reads one file out of a volume, or null when it isn't there. */
  async get(
    volume: string,
    mountAt: string,
    file: string,
    maxBytes = 8 * 1024 * 1024,
  ): Promise<Buffer | null> {
    const result = await docker(
      [
        "run",
        "--rm",
        "--network=none",
        ...this.hardening({ memoryMb: 128, cpus: 1, pids: 32, fileMb: 1 }),
        "-v",
        `${volume}:${mountAt}:ro`,
        "--entrypoint=cat",
        IMAGES.app,
        path.posix.join(mountAt, file),
      ],
      { maxBytes },
    );
    return result.code === 0 ? result.stdout : null;
  }

  /** The reusable parts the build left, read by a container with no network. */
  async readParts(): Promise<Learned> {
    const result = await docker(
      [
        "run",
        "--rm",
        "--network=none",
        ...this.hardening({ memoryMb: 256, cpus: 1, pids: 32, fileMb: 1 }),
        "-v",
        `${this.v.work}:/workspace:ro`,
        "--entrypoint=node",
        IMAGES.app,
        "-e",
        READ_PARTS,
      ],
      { maxBytes: 8 * 1024 * 1024 },
    );
    if (result.code !== 0) return { parts: [], used: [] };
    return JSON.parse(result.stdout.toString("utf8")) as Learned;
  }

  async startGateway(kind: GatewayKind): Promise<void> {
    const { config } = this;
    const { name, inner, volume, alias, budget, models } = {
      build: {
        name: this.c.gateway,
        inner: this.n.inside,
        volume: this.v.gateway,
        alias: "gateway",
        budget: config.buildBudgetUsd,
        // The build also tries out the AI its app will use.
        models: [config.buildModel, config.appModel],
      },
      check: {
        name: this.c.checkGateway,
        inner: this.n.testing,
        volume: this.v.checkGateway,
        alias: "gateway",
        budget: config.checkBudgetUsd,
        models: [config.checkModel],
      },
      app: {
        name: this.c.appGateway,
        inner: this.n.app,
        volume: this.v.appGateway,
        alias: "ai",
        budget: config.appBudgetUsd,
        models: [config.appModel],
      },
    }[kind];
    if ((await this.state(name))?.running) return;
    await docker(["rm", "-f", name]);
    await this.network(this.n.outside, false);
    await this.network(inner, true);
    await this.volume(volume);
    // "-e NAME" with no value: the key goes through docker's environment, not its command line.
    await dockerOk(
      [
        "create",
        "--name",
        name,
        "--restart=unless-stopped",
        `--network=${this.n.outside}`,
        ...this.hardening({ memoryMb: 512, cpus: 1, pids: 64, fileMb: 16 }),
        "-e",
        "ANTHROPIC_API_KEY",
        "-e",
        `FW_BUDGET_USD=${budget}`,
        "-e",
        `FW_MAX_REQUESTS=${config.maxModelRequests}`,
        "-e",
        `FW_MAX_OUTPUT_TOKENS=${config.maxOutputTokens}`,
        "-e",
        `FW_MODELS=${models.join(",")}`,
        "-e",
        `FW_NPM=${kind === "build" ? 1 : 0}`,
        "-v",
        `${volume}:/state`,
        IMAGES.sidecar,
        "node",
        "gateway.mjs",
      ],
      { env: { ANTHROPIC_API_KEY: config.modelKey } },
    );
    await dockerOk(["network", "connect", `--alias=${alias}`, inner, name]);
    await dockerOk(["start", name]);
  }

  async usage(kind: GatewayKind): Promise<Usage | null> {
    const raw = await this.get(
      { build: this.v.gateway, check: this.v.checkGateway, app: this.v.appGateway }[kind],
      "/state",
      "usage.json",
    );
    try {
      return raw ? (JSON.parse(raw.toString("utf8")) as Usage) : null;
    } catch {
      return null;
    }
  }

  buildArgs(goalDir: string, seconds: number): string[] {
    const { config } = this;
    return [
      "--name",
      this.c.build,
      `--network=${this.n.inside}`,
      ...this.hardening({
        memoryMb: config.buildMemoryMb,
        cpus: config.buildCpus,
        pids: 512,
        fileMb: Math.min(2048, config.buildDiskMb),
      }),
      "--shm-size=512m",
      "-v",
      `${this.v.work}:/workspace`,
      "-v",
      `${this.v.home}:/home/node`,
      "-e",
      "ANTHROPIC_BASE_URL=http://gateway:8080",
      "-e",
      `FW_GOAL_DIR=${goalDir}`,
      "-e",
      `AI_MODEL=${config.appModel}`,
      "-e",
      `FW_TIME_LIMIT_SECONDS=${Math.max(60, Math.floor(seconds))}`,
      IMAGES.builder,
    ];
  }

  async startBuild(goalDir: string, seconds: number): Promise<void> {
    await docker(["rm", "-f", this.c.build]);
    await dockerOk([
      "run",
      "-d",
      ...this.buildArgs(goalDir, seconds),
      "bash",
      "/opt/first-win/build.sh",
    ]);
  }

  /** Space used by the build's files, in MB. */
  async buildDiskMb(): Promise<number> {
    const result = await docker(["exec", this.c.build, "du", "-smc", "/workspace", "/home/node"]);
    return Number(/(\d+)\s+total/.exec(result.stdout.toString("utf8"))?.[1] ?? 0);
  }

  /** Replaces one volume with a copy of another. */
  async replaceVolume(from: string, to: string): Promise<void> {
    await dockerOk(["volume", "rm", "-f", to]);
    await this.volume(to);
    await this.copyVolume(from, to);
  }

  /** Takes a copy of the finished work for hosting, so later work cannot change what is live. */
  async snapshotApp(): Promise<void> {
    await docker(["rm", "-f", this.c.app]);
    for (const volume of [this.v.app, this.v.data]) {
      await docker(["volume", "rm", "-f", volume]);
      await this.volume(volume);
    }
    await this.copyVolume(this.v.work, this.v.app);
  }

  private async copyVolume(from: string, to: string): Promise<void> {
    await dockerOk(
      [
        "run",
        "--rm",
        "--network=none",
        ...this.hardening({ memoryMb: 512, cpus: 1, pids: 32, fileMb: 2048 }),
        "-v",
        `${from}:/from:ro`,
        "-v",
        `${to}:/workspace`,
        "--entrypoint=cp",
        IMAGES.app,
        "-a",
        "/from/.",
        "/workspace/",
      ],
      { timeoutMs: 600_000 },
    );
  }

  /** Gives the finished app a full AI allowance again, so testing never uses up the customer's. */
  async resetAppAi(): Promise<void> {
    await docker(["rm", "-f", this.c.appGateway]);
    await docker(["volume", "rm", "-f", this.v.appGateway]);
  }

  /** The finished app: no way out except its own capped AI, no key, its own files read-only. */
  async startApp(): Promise<void> {
    await this.startGateway("app");
    const state = await this.state(this.c.app);
    if (state?.running) return;
    await this.network(this.n.app, true);
    if (state) return void (await dockerOk(["start", this.c.app]));
    await dockerOk([
      "run",
      "-d",
      "--name",
      this.c.app,
      "--restart=unless-stopped",
      `--network=${this.n.app}`,
      "--network-alias=app",
      `--network-alias=${APP_HOST}`,
      ...this.hardening({ memoryMb: 1024, cpus: 1, pids: 256, fileMb: 256 }),
      "-v",
      `${this.v.app}:/workspace:ro`,
      "-v",
      `${this.v.data}:/data`,
      "-e",
      "PORT=8080",
      "-e",
      "DATA_DIR=/data",
      "-e",
      "HOME=/tmp",
      "-e",
      "NODE_ENV=production",
      "-e",
      "ANTHROPIC_BASE_URL=http://ai:8080",
      "-e",
      "ANTHROPIC_API_KEY=placeholder",
      "-e",
      `AI_MODEL=${this.config.appModel}`,
      IMAGES.app,
      // Output goes to a small file in /tmp: only read back to explain a failed start.
      "bash",
      "-c",
      "exec bash /workspace/start.sh > >(head -c 200000 > /tmp/app.log; exec cat > /dev/null) 2>&1",
    ]);
  }

  /** Empties what a live app has saved. The next startApp() brings it back. */
  async clearAppData(): Promise<void> {
    await docker(["rm", "-f", this.c.app]);
    await docker(["volume", "rm", "-f", this.v.data]);
    await this.volume(this.v.data);
  }

  async appHealthy(): Promise<boolean> {
    const script =
      "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.status===200?0:1),()=>process.exit(1))";
    return (await docker(["exec", this.c.app, "node", "-e", script])).code === 0;
  }

  /** Size of what a live app has saved, in MB. */
  async appDataMb(): Promise<number> {
    const result = await docker(["exec", this.c.app, "du", "-sm", "/data"]);
    return Number(/^(\d+)/.exec(result.stdout.toString("utf8"))?.[1] ?? 0);
  }

  async appLog(): Promise<string> {
    return (
      await docker(["exec", this.c.app, "tail", "-c", "2000", "/tmp/app.log"])
    ).stdout.toString("utf8");
  }

  async startCheck(input: {
    system: string;
    message: string;
    model: string;
    maxTurns: number;
    files: { name: string; data: Buffer }[];
  }): Promise<void> {
    const { files, ...settings } = input;
    await docker(["rm", "-f", this.c.check]);
    await docker(["volume", "rm", "-f", this.v.check]);
    await this.volume(this.v.check);
    await this.put(this.v.check, "/home/node", IMAGES.checker, [
      { path: "in/check.json", data: JSON.stringify(settings) },
      ...files.map((file) => ({ path: `in/files/${file.name}`, data: file.data })),
    ]);
    await dockerOk([
      "create",
      "--name",
      this.c.check,
      `--network=${this.n.app}`,
      ...this.hardening({ memoryMb: 2048, cpus: this.config.buildCpus, pids: 512, fileMb: 256 }),
      "--shm-size=512m",
      "-v",
      `${this.v.check}:/home/node`,
      "-e",
      "ANTHROPIC_BASE_URL=http://gateway:8080",
      IMAGES.checker,
      "timeout",
      "--kill-after=30",
      "2700",
      "node",
      "/opt/first-win/check.mjs",
    ]);
    await dockerOk(["network", "connect", this.n.testing, this.c.check]);
    await dockerOk(["start", this.c.check]);
  }

  async checkOutput(): Promise<CheckerOutput | null> {
    const raw = await this.get(this.v.check, "/home/node", "out/verdict.json");
    if (!raw) return null;
    try {
      const verdict = JSON.parse(raw.toString("utf8")) as Omit<CheckerOutput, "shots"> & {
        shots: { name: string }[];
      };
      const shots: CheckerOutput["shots"] = [];
      for (const { name } of verdict.shots) {
        if (!/^shot-\d{2}\.png$/.test(name)) continue;
        const data = await this.get(this.v.check, "/home/node", `out/${name}`);
        if (data) shots.push({ name, data });
      }
      return { ...verdict, shots };
    } catch {
      return null;
    }
  }

  async startLink(port: number, passcode: string): Promise<void> {
    if ((await this.state(this.c.link))?.running) return;
    await docker(["rm", "-f", this.c.link]);
    await this.network(this.n.outside, false);
    await dockerOk(
      [
        "create",
        "--name",
        this.c.link,
        "--restart=unless-stopped",
        `--network=${this.n.outside}`,
        "--network-alias=link",
        ...this.hardening({ memoryMb: 256, cpus: 1, pids: 64, fileMb: 1 }),
        "-p",
        `${this.config.bindAddress}:${port}:8080`,
        "-e",
        "PASSCODE",
        IMAGES.sidecar,
        "node",
        "link.mjs",
      ],
      { env: { PASSCODE: passcode } },
    );
    await dockerOk(["network", "connect", this.n.app, this.c.link]);
    await dockerOk(["start", this.c.link]);
  }

  /** Starts the public tunnel if needed and returns its host name. */
  async startTunnel(): Promise<string> {
    if (!(await this.state(this.c.tunnel))?.running) {
      await docker(["rm", "-f", this.c.tunnel]);
      await dockerOk([
        "run",
        "-d",
        "--name",
        this.c.tunnel,
        `--network=${this.n.outside}`,
        ...this.hardening({ memoryMb: 256, cpus: 1, pids: 64, fileMb: 1 }),
        IMAGES.tunnel,
        "tunnel",
        "--no-autoupdate",
        "--metrics=0.0.0.0:2000",
        "--url=http://link:8081",
      ]);
    }
    const script = `fetch('http://${this.c.tunnel}:2000/quicktunnel').then(r=>r.json()).then(j=>console.log(j.hostname))`;
    for (let i = 0; i < 30; i++) {
      const host = (await docker(["exec", this.c.link, "node", "-e", script])).stdout
        .toString("utf8")
        .trim();
      if (/^[a-z0-9-]+\.trycloudflare\.com$/.test(host)) return host;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    await this.stopTunnel();
    throw new RunnerError("The public tunnel did not start.");
  }

  /** The public door is locked whenever the link container starts. Takes effect at once. */
  async openDoor(): Promise<void> {
    await dockerOk(["exec", this.c.link, "touch", "/tmp/open"]);
  }

  async lockDoor(): Promise<void> {
    await docker(["exec", this.c.link, "rm", "-f", "/tmp/open"]);
  }

  async stopTunnel(): Promise<void> {
    await docker(["rm", "-f", this.c.tunnel]);
  }

  /** Removes what was only needed for building and checking. The work itself stays, for changes. */
  async removeWorkshop(): Promise<void> {
    await this.remove(
      [this.c.build, this.c.gateway, this.c.check, this.c.checkGateway],
      [this.n.inside, this.n.testing],
      [this.v.home, this.v.gateway, this.v.checkGateway, this.v.check],
    );
  }

  /** Removes everything that belongs to this build, by exact name, and makes sure it is gone. */
  async destroy(): Promise<void> {
    await this.remove(Object.values(this.c), Object.values(this.n), Object.values(this.v));
    const filter = `label=${LABEL}.build=${this.handle}`;
    const left =
      (await dockerOk(["ps", "-aq", "--filter", filter])) +
      (await dockerOk(["volume", "ls", "-q", "--filter", filter])) +
      (await dockerOk(["network", "ls", "-q", "--filter", filter]));
    if (left) throw new RunnerError("Some of the build could not be removed yet.");
  }

  private async remove(containers: string[], networks: string[], volumes: string[]): Promise<void> {
    for (const name of containers) await docker(["rm", "-f", "-v", name]);
    for (const name of networks) await docker(["network", "rm", name]);
    for (const name of volumes) await docker(["volume", "rm", "-f", name]);
  }
}
