import { createServer, type Server } from "node:http";
import { IMAGES, Sandbox, type CheckerOutput, type Usage } from "../sandbox";
import type { SandboxLike } from "../runner";
import type { Learned } from "../api";
import type { Config } from "../config";

/** One pretend Docker, shared by every sandbox in a test, so a "restarted" runner finds it again. */
export class FakeDocker {
  containers = new Map<string, { running: boolean; exitCode: number }>();
  volumes = new Map<string, Map<string, Buffer>>();
  calls: string[] = [];
  servers = new Map<string, Server>();
  healthy = true;
  parts: Learned = { parts: [], used: [] };
  unhealthy?: (sandbox: FakeSandbox) => boolean;
  doors = new Map<string, boolean>();
  tunnels = 0;
  /** What happens when a build starts. */
  onBuild: (sandbox: FakeSandbox, round: number) => void = (s) => s.finishBuild("passed");
  onCheck: (attempt: number) => CheckerOutput | null = () => this.verdict(true);
  passCount = 2;
  spent: Partial<Usage> = {};
  private checks = 0;

  verdict(pass: boolean | boolean[]): CheckerOutput {
    const list = Array.isArray(pass) ? pass : Array.from({ length: this.passCount }, () => pass);
    return {
      text: JSON.stringify({
        results: list.map((p, i) => ({ n: i + 1, pass: p, evidence: `saw ${i + 1}` })),
      }),
      error: "",
      browserCalls: 3,
      shots: [{ name: "shot-01.png", data: Buffer.from("png") }],
    };
  }
  nextCheck(): CheckerOutput | null {
    return this.onCheck(++this.checks);
  }
  async close(): Promise<void> {
    for (const server of this.servers.values()) {
      server.closeAllConnections();
      server.close();
    }
  }
}

export class FakeSandbox implements SandboxLike {
  private readonly names: Sandbox;
  private output: CheckerOutput | null = null;
  constructor(
    readonly handle: string,
    private readonly config: Config,
    readonly fake: FakeDocker,
  ) {
    this.names = new Sandbox(handle, config);
  }
  get prefix() {
    return this.names.prefix;
  }
  get c() {
    return this.names.c;
  }
  get n() {
    return this.names.n;
  }
  get v() {
    return this.names.v;
  }
  private up(name: string) {
    this.fake.containers.set(name, { running: true, exitCode: 0 });
  }
  hardening = () => [];
  buildArgs = () => [];
  async state(name: string) {
    return this.fake.containers.get(name) ?? null;
  }
  async network() {}
  async volume(name: string) {
    if (!this.fake.volumes.has(name)) this.fake.volumes.set(name, new Map());
  }
  async put(
    volume: string,
    _at: string,
    _image: string,
    files: { path: string; data: Buffer | string }[],
  ) {
    await this.volume(volume);
    for (const f of files) this.fake.volumes.get(volume)!.set(f.path, Buffer.from(f.data));
  }
  async get(volume: string, _at: string, file: string) {
    return this.fake.volumes.get(volume)?.get(file) ?? null;
  }
  async startGateway(kind: string) {
    this.up(
      kind === "build" ? this.c.gateway : kind === "app" ? this.c.appGateway : this.c.checkGateway,
    );
  }
  async usage() {
    return {
      requests: 1,
      refused: 0,
      usd: 0.5,
      inputTokens: 1,
      cacheReadTokens: 1,
      cacheWriteTokens: 1,
      outputTokens: 1,
      budgetReached: false,
      ...this.fake.spent,
    };
  }
  async startBuild(dir: string) {
    const round = Number(dir.split("-").pop());
    this.fake.calls.push(`build ${round}`);
    this.up(this.c.build);
    this.fake.onBuild(this, round);
  }
  finishBuild(status: string, ownProof = status === "passed") {
    const round = this.fake.calls
      .filter((c) => c.startsWith("build"))
      .at(-1)
      ?.split(" ")[1];
    this.fake.volumes
      .get(this.v.home)!
      .set(`goal-${round}/result.json`, Buffer.from(JSON.stringify({ status })));
    this.fake.volumes
      .get(this.v.home)!
      .set(`goal-${round}/verify-last.json`, Buffer.from(JSON.stringify({ pass: ownProof })));
    this.fake.containers.set(this.c.build, { running: false, exitCode: 0 });
  }
  async buildDiskMb() {
    return 1;
  }
  async readParts() {
    return this.fake.parts;
  }
  async replaceVolume(from: string, to: string) {
    this.fake.volumes.set(to, new Map(this.fake.volumes.get(from) ?? []));
  }
  async snapshotApp() {
    this.fake.calls.push("snapshot");
    this.fake.containers.delete(this.c.app);
    this.fake.volumes.set(this.v.app, new Map(this.fake.volumes.get(this.v.work) ?? []));
  }
  async startApp() {
    if (!this.fake.containers.get(this.c.app)?.running) this.up(this.c.app);
  }
  async resetAppAi() {
    this.fake.calls.push("fresh ai");
  }
  async clearAppData() {
    this.fake.calls.push("clear");
  }
  async appHealthy() {
    if (this.fake.unhealthy?.(this)) return false;
    return this.fake.healthy;
  }
  async appDataMb() {
    return 1;
  }
  async appLog() {
    return "log";
  }
  async startCheck() {
    this.fake.calls.push("check");
    this.output = this.fake.nextCheck();
  }
  async checkOutput() {
    return this.output;
  }
  async startLink(port: number) {
    if (this.fake.containers.get(this.c.link)?.running) return;
    this.up(this.c.link);
    const server = createServer((_q, r) => r.end("ok"));
    await new Promise<void>((resolve) => server.listen(port, this.config.bindAddress, resolve));
    this.fake.servers.set(this.c.link, server);
  }
  async startTunnel() {
    if (!this.fake.containers.get(this.c.tunnel)?.running) {
      this.fake.calls.push("tunnel");
      this.fake.tunnels++;
    }
    this.up(this.c.tunnel);
    return `words-${this.fake.tunnels}.trycloudflare.com`;
  }
  async openDoor() {
    this.fake.calls.push("open");
    this.fake.doors.set(this.handle, true);
  }
  async lockDoor() {
    this.fake.calls.push("lock");
    this.fake.doors.set(this.handle, false);
  }
  async stopTunnel() {
    this.fake.calls.push("tunnel stopped");
    this.fake.containers.delete(this.c.tunnel);
  }
  async removeWorkshop() {
    this.fake.calls.push("workshop");
    for (const c of [this.c.build, this.c.gateway]) this.fake.containers.delete(c);
  }
  async destroy() {
    this.fake.calls.push("destroy");
    for (const c of Object.values(this.c)) this.fake.containers.delete(c);
    for (const v of Object.values(this.v)) this.fake.volumes.delete(v);
    const server = this.fake.servers.get(this.c.link);
    server?.closeAllConnections();
    server?.close();
    this.fake.servers.delete(this.c.link);
  }
}
export { IMAGES };
