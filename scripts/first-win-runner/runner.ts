import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import {
  type CheckResult,
  type Claim,
  type Completion,
  type Lease,
  LeaseLost,
  type SiteApi,
  SiteError,
  type Learned,
  type LibraryPart,
} from "./api";
import { CHECK_SYSTEM_PROMPT, checkMessage, judge } from "./checker";
import type { Config } from "./config";
import { changeCheck, changeGoal, firstGoal, goalDir, repairGoal, safeFileNames } from "./goal";
import { BuildFailure, type Log, RunnerError, safeError } from "./log";
import { libraryFiles, privateValues, shareable } from "./parts";
import { handleFor, IMAGES, type Sandbox } from "./sandbox";
import { type Outside, outside as realOutside } from "./outside";
import type { BuildState, Store } from "./store";

type StopReason = "cancel" | "lease" | "close" | "shutdown";
type SiteClient = Pick<
  SiteApi,
  | "claim"
  | "file"
  | "heartbeat"
  | "complete"
  | "reveals"
  | "publicUrl"
  | "claimChange"
  | "changeFile"
  | "reportChange"
  | "alive"
  | "library"
  | "learned"
>;
export type SandboxLike = Pick<Sandbox, keyof Sandbox>;

const MINUTE = 60_000;
const HEALTH_TRIES = 90;
/** How long a new public address may take to start working. Cloudflare can need over 20 minutes
 * (cloudflared issue 1835), and a replacement starts that wait again. */
const NEW_ADDRESS_MS = 30 * MINUTE;
/** How long an address that worked may stay silent before it is replaced. */
const SILENT_ADDRESS_MS = 3 * MINUTE;
const MAX_APP_DATA_MB = 1024;
const lease = (state: BuildState): Lease => ({
  buildId: state.claim.buildId,
  leaseToken: state.claim.leaseToken,
});

const FAILURES = {
  file: [
    "file-mismatch",
    "One of the exported files did not arrive intact, so nothing was built from it.",
  ],
  time: ["time-limit", "The build ran out of time before every pass check worked."],
  budget: ["budget", "The build reached its spending limit before every pass check worked."],
  disk: ["disk-limit", "The build used more disk space than it is allowed, so it was stopped."],
  unfinished: ["not-finished", "EZ Coder stopped before every pass check worked."],
  start: [
    "did-not-start",
    "The software was built, but it did not start in the place it has to run.",
  ],
  checks: [
    "checks-failed",
    "The software was built and runs, but the independent test found that not every pass check works.",
  ],
  tester: [
    "check-unfinished",
    "The software was built, but the independent test could not be completed, so it is not proven.",
  ],
  machine: [
    "machine",
    "Something went wrong on the build machine. The build itself may be fine; it needs a person to look.",
  ],
} as const;
const failure = (kind: keyof typeof FAILURES) =>
  new BuildFailure(...(FAILURES[kind] as unknown as [string, string]));

export class Runner {
  private readonly active = new Map<string, { stop: AbortController; done: Promise<void> }>();
  /** Builds with a finished app, or being taken down. */
  private readonly hosted = new Map<string, BuildState>();
  /** Link work in progress. One job at a time per build. */
  private readonly busy = new Map<string, Promise<void>>();
  private readonly shutdown = new AbortController();
  private ticks = 0;

  constructor(
    private readonly config: Config,
    private readonly api: SiteClient,
    private readonly store: Store,
    private readonly sandboxFor: (handle: string) => SandboxLike,
    private readonly log: Log,
    private readonly outside: Outside = realOutside,
  ) {}

  /** Picks up where the last run stopped, then works until stop() is called. */
  async run(): Promise<void> {
    const saved = this.store.load();
    const finished = (state: BuildState) => state.stage === "hosted" || state.stage === "closing";
    for (const state of saved) this.log(`${state.handle} resuming at "${state.stage}"`);
    // Demos first, because a change looks for the demo it belongs to.
    for (const state of saved.filter(finished)) this.hosted.set(state.handle, state);
    for (const state of saved.filter((item) => !finished(item))) this.begin(state);
    await Promise.all([
      this.loop("claim", this.config.timing.claimMs, () => this.claimNext()),
      this.loop("links", this.config.timing.revealMs, () => this.links()),
    ]);
    await Promise.all([...this.active.values()].map((build) => build.done));
    await Promise.all(this.busy.values());
  }

  /** Stops the runner only. Containers carry on, and the next run() resumes them. */
  stop(): void {
    this.shutdown.abort("shutdown" satisfies StopReason);
    for (const build of this.active.values()) build.stop.abort("shutdown" satisfies StopReason);
  }

  private async loop(name: string, everyMs: number, work: () => Promise<void>): Promise<void> {
    let lastProblem = "";
    while (!this.shutdown.signal.aborted) {
      try {
        await work();
        if (lastProblem) this.log(`${name}: working again`);
        lastProblem = "";
      } catch (error) {
        const problem = safeError(error);
        if (problem !== lastProblem) this.log(`${name}: ${problem} (will keep trying)`);
        lastProblem = problem;
      }
      await delay(everyMs, undefined, { signal: this.shutdown.signal }).catch(() => undefined);
    }
  }

  // ---- Claiming ------------------------------------------------------------------------------

  /** A change comes before a new build: someone is waiting to look at it. */
  private async claimNext(): Promise<void> {
    await this.claimChanges();
    while (this.active.size < this.config.concurrency && this.hosted.size < this.config.maxHosted) {
      const claim = await this.api.claim();
      if (!claim || this.shutdown.signal.aborted) return;
      const handle = handleFor(claim.buildId);
      const old = this.active.get(handle);
      if (old) {
        old.stop.abort("lease" satisfies StopReason);
        await old.done;
      }
      await this.busy.get(handle);
      this.hosted.delete(handle);
      const state: BuildState = {
        handle,
        claim,
        fileNames: safeFileNames(claim.files.map((file) => file.name)),
        stage: "preparing",
        round: 0,
        restarts: 0,
        startedAt: Date.now(),
        checks: [],
      };
      this.store.save(state);
      this.log(
        `${handle} claimed (attempt ${claim.attempt}, ${claim.files.length} files, ${claim.passChecks.length} pass checks)`,
      );
      this.begin(state);
    }
  }

  private async claimChanges(): Promise<void> {
    if (!this.hosted.size) return;
    while (this.active.size < this.config.concurrency) {
      const holding = this.store.load().flatMap((state) => (state.change ? [state.change.id] : []));
      const claim = await this.api.claimChange(holding);
      if (!claim || this.shutdown.signal.aborted) return;
      const { changeId, text, earlier, ...rest } = claim;
      const demo = handleFor(claim.buildId);
      if (this.hosted.get(demo)?.stage !== "hosted") {
        await this.api.reportChange(changeId, {
          status: "failed",
          result: "This demo is not on the build machine any more.",
        });
        continue;
      }
      const handle = handleFor(`change:${changeId}`);
      const state: BuildState = {
        handle,
        claim: {
          ...rest,
          // Earlier changes are tested again too, so a new one can't quietly undo them.
          passChecks: [...claim.passChecks, ...[...earlier, text].map(changeCheck)],
          leaseToken: "change",
          callAt: null,
          attempt: 1,
        },
        change: { id: changeId, demo },
        changeText: text,
        fileNames: safeFileNames(claim.files.map((file) => file.name)),
        stage: "preparing",
        round: 0,
        restarts: 0,
        startedAt: Date.now(),
        checks: [],
      };
      this.store.save(state);
      this.log(`${handle} is a change to ${demo}`);
      this.begin(state);
    }
  }

  // ---- One build -----------------------------------------------------------------------------

  private begin(state: BuildState): void {
    const stop = new AbortController();
    const done = this.drive(state, stop).finally(() => this.active.delete(state.handle));
    this.active.set(state.handle, { stop, done });
  }

  private async drive(state: BuildState, stop: AbortController): Promise<void> {
    const sandbox = this.sandboxFor(state.handle);
    const heart = this.heartbeats(state, stop);
    let problems = 0;
    try {
      // Before touching anything, make sure this build is still ours.
      await heart.first;
      while (state.stage !== "hosted") {
        stop.signal.throwIfAborted();
        const before = `${state.stage}${state.round}`;
        try {
          await this.step(state, sandbox, stop.signal);
        } catch (error) {
          if (stop.signal.aborted || error instanceof LeaseLost) throw error;
          if (error instanceof BuildFailure) {
            this.log(`${state.handle} failed: ${error.code}`);
            this.fail(state, error);
          } else {
            problems++;
            this.log(
              `${state.handle} problem while ${state.stage}: ${safeError(error)} (try ${problems})`,
            );
            // A finished build is never thrown away because the site is down: keep trying to report
            // until it gets through or the site says the lease is lost.
            if (problems >= 4 && state.stage !== "reporting") {
              this.fail(state, failure("machine"));
              problems = 0;
            } else
              await delay(this.config.timing.retryMs * Math.min(problems, 4), undefined, {
                signal: stop.signal,
              });
          }
        }
        // A removed build must not be written back to disk.
        if ((state.stage as string) !== "removed") this.store.save(state);
        if (`${state.stage}${state.round}` !== before) {
          problems = 0;
          this.log(
            `${state.handle} now ${state.stage}${state.round ? ` (repair ${state.round})` : ""}`,
          );
        }
        if ((state.stage as string) === "removed") return;
      }
      this.hosted.set(state.handle, state);
      // Start warming the public address now, not at the next round.
      void this.background(state.handle, () => this.keepUp(state));
    } catch (error) {
      const reason = (
        stop.signal.aborted ? stop.signal.reason : error instanceof LeaseLost ? "lease" : "error"
      ) as string;
      if (reason === "shutdown") return;
      this.log(`${state.handle} stopped: ${reason}`);
      await this.record(state, reason, sandbox);
      if (state.change) return await this.dropChange(state, sandbox);
      // Taken down by the links loop, which keeps trying until everything is gone.
      state.stage = "closing";
      if (reason === "lease") state.claim.leaseToken = "lost";
      this.store.save(state);
      this.hosted.set(state.handle, state);
      await this.background(state.handle, () => this.takeDown(state));
    } finally {
      heart.end();
    }
  }

  private heartbeats(
    state: BuildState,
    stop: AbortController,
  ): { first: Promise<void>; end: () => void } {
    const beat = async () => {
      try {
        if (state.change) {
          if (this.hosted.get(state.change.demo)?.stage !== "hosted")
            return stop.abort("close" satisfies StopReason);
          await this.api.reportChange(state.change.id, { status: "working", stage: state.stage });
          return;
        }
        const { cancel } = await this.api.heartbeat(
          lease(state),
          state.stage,
          state.round ? `Repair ${state.round}` : undefined,
        );
        if (cancel) stop.abort("cancel" satisfies StopReason);
      } catch (error) {
        if (error instanceof LeaseLost) stop.abort("lease" satisfies StopReason);
        else this.log(`${state.handle} heartbeat: ${safeError(error)}`);
      }
    };
    const timer = setInterval(() => void beat(), this.config.timing.heartbeatMs);
    return { first: beat(), end: () => clearInterval(timer) };
  }

  private fail(state: BuildState, error: BuildFailure): void {
    state.completion = {
      status: "failed",
      summary: error.reason,
      error: error.reason,
      checks: state.checks.length
        ? state.checks
        : state.claim.passChecks.map((check) => ({ check, pass: false, evidence: "Not proven." })),
    };
    state.stage = "reporting";
  }

  private async step(state: BuildState, sandbox: SandboxLike, signal: AbortSignal): Promise<void> {
    if (state.stage === "preparing") return this.prepare(state, sandbox);
    if (state.stage === "building") return this.build(state, sandbox, signal);
    if (state.stage === "checking") return this.check(state, sandbox, signal);
    if (state.stage === "hosting") return this.host(state, sandbox, signal);
    return this.report(state, sandbox);
  }

  /** Fresh copies from the site, each checked against its fingerprint. */
  private async prospectFiles(state: BuildState): Promise<{ name: string; data: Buffer }[]> {
    const { claim, fileNames } = state;
    const files: { name: string; data: Buffer }[] = [];
    for (const [index, file] of claim.files.entries()) {
      let good: Buffer | undefined;
      for (let attempt = 0; attempt < 2 && !good; attempt++) {
        const data = state.change
          ? await this.api.changeFile(state.change.id, file.id)
          : await this.api.file(claim, file.id);
        const sum = createHash("sha256").update(data).digest("hex");
        if (data.length === file.bytes && sum === file.sha256.toLowerCase()) good = data;
      }
      if (!good) throw failure("file");
      files.push({ name: fileNames[index]!, data: good });
    }
    return files;
  }

  private async prepare(state: BuildState, sandbox: SandboxLike): Promise<void> {
    await sandbox.destroy();
    const { claim, fileNames, handle } = state;
    if (state.change) {
      // The live demo is only read here. Nothing the change does can reach it.
      await sandbox.replaceVolume(this.sandboxFor(state.change.demo).v.work, sandbox.v.work);
      await sandbox.volume(sandbox.v.home);
      await sandbox.put(
        sandbox.v.home,
        "/home/node",
        IMAGES.builder,
        changeGoal(handle, claim, fileNames, this.config.buildModel, state.changeText ?? ""),
      );
      state.stage = "building";
      return;
    }
    const inputs = (await this.prospectFiles(state)).map(({ name, data }) => ({
      path: `input/${name}`,
      data,
    }));
    await sandbox.volume(sandbox.v.work);
    await sandbox.volume(sandbox.v.home);
    await sandbox.put(sandbox.v.work, "/workspace", IMAGES.builder, [
      ...inputs,
      { path: "PRD.md", data: claim.prd },
      ...libraryFiles(await this.library()),
    ]);
    await sandbox.put(
      sandbox.v.home,
      "/home/node",
      IMAGES.builder,
      firstGoal(handle, claim, fileNames, this.config.buildModel),
    );
    state.stage = "building";
  }

  /** A build never waits on the library: without it, it just starts from nothing. */
  private async library(): Promise<LibraryPart[]> {
    return this.api.library().catch((error: unknown) => {
      this.log(`library: ${safeError(error)}`);
      return [];
    });
  }

  /** Parts worth keeping. Anything holding this client's own data is dropped here. */
  private async gatherParts(state: BuildState, sandbox: SandboxLike): Promise<Learned> {
    const { parts, used } = await sandbox.readParts();
    const texts = await Promise.all(
      state.fileNames.map(async (name) =>
        /\.(?:png|jpe?g)$/i.test(name)
          ? null
          : sandbox.get(sandbox.v.check, "/home/node", `session/source/${name}.txt`),
      ),
    );
    // A file we cannot compare with means we cannot promise a part is clean.
    if (texts.includes(null)) return { parts: [], used };
    const kept = shareable(parts, privateValues(texts.map((text) => text!.toString("utf8"))));
    this.log(`${state.handle} left ${kept.length} of ${parts.length} parts for the library`);
    return { parts: kept, used };
  }

  private msLeft(state: BuildState): number {
    return state.startedAt + this.config.maxMs - Date.now();
  }

  private async build(state: BuildState, sandbox: SandboxLike, signal: AbortSignal): Promise<void> {
    if (this.msLeft(state) <= 0) throw failure("time");
    const { build } = sandbox.c;
    const dir = goalDir(state.round);
    await sandbox.startGateway("build");
    let container = await sandbox.state(build);
    const readGoal = async (file: string) => {
      const raw = await sandbox.get(
        sandbox.v.home,
        "/home/node",
        `${dir.split("/").pop()}/${file}`,
      );
      try {
        return raw
          ? (JSON.parse(raw.toString("utf8")) as { status?: string; pass?: boolean })
          : null;
      } catch {
        return null;
      }
    };
    if (state.startedRound !== state.round) {
      await sandbox.startBuild(dir, this.msLeft(state) / 1000);
      state.startedRound = state.round;
      state.restarts = 0;
      this.store.save(state);
    } else if (!container?.running && !(await readGoal("result.json"))) {
      // The computer or Docker restarted under it. EZ Coder carries on from its saved Goal.
      if (++state.restarts > 3) throw failure("unfinished");
      this.log(`${state.handle} restarting the build container (${state.restarts} of 3)`);
      await sandbox.startBuild(dir, this.msLeft(state) / 1000);
      this.store.save(state);
    }
    for (let polls = 1; ; polls++) {
      container = await sandbox.state(build);
      if (!container?.running) break;
      if (this.msLeft(state) <= 0) throw failure("time");
      if (polls % 12 === 0 && (await sandbox.buildDiskMb()) > this.config.buildDiskMb)
        throw failure("disk");
      await delay(this.config.timing.pollMs, undefined, { signal });
    }
    if (this.msLeft(state) <= 0 || container?.exitCode === 124) throw failure("time");
    const [result, proof] = [await readGoal("result.json"), await readGoal("verify-last.json")];
    this.log(
      `${state.handle} Goal ended: ${result?.status ?? "no result"}, own proof ${proof?.pass ? "passed" : "not passed"}`,
    );
    // The Goal's own verdict only decides whether it is worth testing; the independent check decides the rest.
    if (result?.status === "passed" || proof?.pass) {
      state.stage = "checking";
      return;
    }
    if (!result && !(await sandbox.usage("build"))?.budgetReached) return; // killed: go round again
    state.checks = await this.ownResults(state.claim, sandbox);
    throw failure((await sandbox.usage("build"))?.budgetReached ? "budget" : "unfinished");
  }

  /** What the build's own checks said, for an honest failure report. */
  private async ownResults(claim: Claim, sandbox: SandboxLike): Promise<CheckResult[]> {
    const raw = await sandbox.get(sandbox.v.work, "/workspace", "checks/results.json", 1024 * 1024);
    let results: Partial<CheckResult>[] = [];
    try {
      const parsed: unknown = JSON.parse(raw?.toString("utf8") ?? "[]");
      if (Array.isArray(parsed)) results = parsed as Partial<CheckResult>[];
    } catch {
      // No usable results: every check is reported as not proven.
    }
    return claim.passChecks.map((check) => {
      const own = results.find((result) => result?.check === check);
      const pass = own?.pass === true;
      return {
        check,
        pass,
        evidence: `Build's own test: ${String(own?.evidence ?? "not proven").slice(0, 500)}`,
      };
    });
  }

  private async startAndWait(sandbox: SandboxLike, signal: AbortSignal): Promise<boolean> {
    await sandbox.snapshotApp();
    await sandbox.startApp();
    for (let i = 0; i < HEALTH_TRIES; i++) {
      if (await sandbox.appHealthy()) return true;
      await delay(Math.min(1000, this.config.timing.pollMs), undefined, { signal });
    }
    return false;
  }

  private async check(state: BuildState, sandbox: SandboxLike, signal: AbortSignal): Promise<void> {
    const { claim } = state;
    let findings: string;
    let kind: keyof typeof FAILURES;
    if (await this.startAndWait(sandbox, signal)) {
      let verdict = judge(claim.passChecks, null);
      // Not the build's own copies: it could have changed those.
      const files = await this.prospectFiles(state);
      for (let attempt = 0; attempt < 2 && !verdict.finished; attempt++) {
        await sandbox.startGateway("check");
        await sandbox.startCheck({
          system: CHECK_SYSTEM_PROMPT,
          message: checkMessage(claim.passChecks, state.fileNames),
          files,
          model: this.config.checkModel,
          maxTurns: 40,
        });
        while ((await sandbox.state(sandbox.c.check))?.running) {
          await delay(this.config.timing.pollMs, undefined, { signal });
        }
        const output = await sandbox.checkOutput();
        verdict = judge(claim.passChecks, output);
        for (const shot of output?.shots ?? []) {
          this.store.saveEvidence(state.handle, `check-${state.round + 1}-${shot.name}`, shot.data);
        }
      }
      state.checks = verdict.checks;
      this.store.saveEvidence(
        state.handle,
        `check-${state.round + 1}.json`,
        JSON.stringify(verdict, null, 2),
      );
      if (!verdict.finished) throw failure("tester");
      const passed = verdict.checks.filter((result) => result.pass).length;
      this.log(`${state.handle} independent test: ${passed} of ${verdict.checks.length} passed`);
      if (passed === verdict.checks.length) {
        state.stage = "hosting";
        return;
      }
      kind = "checks";
      findings = verdict.checks
        .filter((r) => !r.pass)
        .map((r) => `- Check: ${r.check}\n  What happened: ${r.evidence}`)
        .join("\n");
    } else {
      kind = "start";
      findings = `The app did not answer 200 on /healthz within ${HEALTH_TRIES} seconds in the hosting setup (no internet, /workspace read-only). Its last output:\n${await sandbox.appLog()}`;
    }
    const usage = await sandbox.usage("build");
    const moneyLeft = this.config.buildBudgetUsd - (usage?.usd ?? 0) > 1 && !usage?.budgetReached;
    if (state.round >= this.config.repairRounds || !moneyLeft || this.msLeft(state) < 10 * MINUTE)
      throw failure(kind);
    const round = state.round + 1;
    await sandbox.put(
      sandbox.v.home,
      "/home/node",
      IMAGES.builder,
      repairGoal(state.handle, round, claim, state.fileNames, this.config.buildModel, findings),
    );
    state.round = round;
    state.stage = "building";
  }

  private async host(state: BuildState, sandbox: SandboxLike, signal: AbortSignal): Promise<void> {
    if (state.change) return this.swapIn(state, sandbox);
    // A fresh copy, so nothing the tester typed is left in what the customer sees.
    await sandbox.resetAppAi();
    if (!(await this.startAndWait(sandbox, signal))) throw failure("start");
    state.passcode ??= randomBytes(15).toString("base64url");
    state.port ??= await this.freePort();
    this.store.save(state);
    await sandbox.startLink(state.port, state.passcode);
    const privateUrl = `http://${this.config.bindAddress}:${state.port}`;
    for (let i = 0; ; i++) {
      const ok = await fetch(`${privateUrl}/healthz`, { signal: AbortSignal.timeout(5000) }).then(
        (r) => r.status === 200,
        () => false,
      );
      if (ok) break;
      if (i >= 30) throw new RunnerError("The private link does not answer.");
      await delay(Math.min(1000, this.config.timing.pollMs), undefined, { signal });
    }
    state.learned = await this.gatherParts(state, sandbox).catch((error: unknown) => {
      this.log(`${state.handle} parts: ${safeError(error)}`);
      return { parts: [], used: [] };
    });
    state.completion = {
      status: "ready",
      summary: `The first win is built and running. An independent test proved all ${state.checks.length} pass checks.`,
      checks: state.checks,
      privateUrl,
    };
    state.stage = "reporting";
  }

  /** Puts a tested change in the live demo. The link and its address stay the same. */
  private async swapIn(state: BuildState, sandbox: SandboxLike): Promise<void> {
    const { demo } = state.change!;
    let swapped = false;
    // Never at the same moment as upkeep of that demo, which restarts what it finds stopped.
    while (!swapped) {
      await this.busy.get(demo);
      if (this.hosted.get(demo)?.stage !== "hosted") throw new LeaseLost();
      if (this.busy.has(demo)) continue;
      let problem: unknown;
      await this.background(demo, async () => {
        const live = this.sandboxFor(demo);
        // Not stopped half way by a shutdown: the demo has to be up again afterwards.
        const start = async (from: string) => {
          await live.replaceVolume(from, live.v.work);
          await live.resetAppAi();
          if (!(await this.startAndWait(live, new AbortController().signal)))
            throw new RunnerError("The changed demo did not start.");
        };
        try {
          if (!state.backedUp) {
            await sandbox.replaceVolume(live.v.work, sandbox.v.previous);
            state.backedUp = true;
            this.store.save(state);
          }
          await start(sandbox.v.work);
        } catch (error) {
          problem = error;
          if (state.backedUp) await start(sandbox.v.previous);
        }
      });
      if (problem) {
        this.log(`${demo} kept its old version: ${safeError(problem)}`);
        throw failure("machine");
      }
      swapped = true;
    }
    this.log(`${demo} now has the change ${state.handle}`);
    state.completion = {
      status: "ready",
      summary: "The change is in the demo.",
      checks: state.checks,
    };
    state.stage = "reporting";
  }

  /** Removes the copy a change was made in. The demo itself is not touched. */
  private async dropChange(state: BuildState, sandbox: SandboxLike): Promise<void> {
    await sandbox.destroy();
    this.store.remove(state.handle);
    state.stage = "removed" as BuildState["stage"];
  }

  private async report(state: BuildState, sandbox: SandboxLike): Promise<void> {
    const completion = state.completion as Completion;
    if (state.change) {
      await this.api
        .reportChange(
          state.change.id,
          completion.status === "ready"
            ? { status: "done", result: completion.summary, checks: completion.checks }
            : { status: "failed", result: completion.summary },
        )
        .catch((error: unknown) => {
          if (!(error instanceof SiteError) || !error.permanent) throw error;
          this.log(`${state.handle} the site refused the report (${error.status})`);
        });
      await this.record(state, completion.status, sandbox);
      return this.dropChange(state, sandbox);
    }
    try {
      await this.api.complete(lease(state), completion);
    } catch (error) {
      if (!(error instanceof SiteError) || !error.permanent) throw error;
      // The site will never take this report, so nobody can open the result: do not leave it running.
      this.log(`${state.handle} the site refused the report (${error.status})`);
      completion.status = "failed";
    }
    await this.record(state, completion.status, sandbox);
    if (completion.status === "ready") {
      await sandbox.removeWorkshop();
      state.stage = "hosted";
      return;
    }
    if (this.config.keepFailed) {
      this.log(
        `${state.handle} kept for a look, because FIRST_WIN_KEEP_FAILED is on. Remove it with: cleanup ${state.handle}`,
      );
    } else {
      await sandbox.destroy();
    }
    this.store.remove(state.handle);
    state.stage = "removed" as BuildState["stage"];
  }

  /** Numbers for the owner: time and cost, nothing from the prospect. */
  private async record(state: BuildState, outcome: string, sandbox: SandboxLike): Promise<void> {
    const [build, check] = await Promise.all([
      sandbox.usage("build"),
      sandbox.usage("check"),
    ]).catch(() => [null, null]);
    const sum = (
      key: "requests" | "inputTokens" | "cacheReadTokens" | "cacheWriteTokens" | "outputTokens",
    ) => (build?.[key] ?? 0) + (check?.[key] ?? 0);
    const line = {
      handle: state.handle,
      outcome,
      minutes: Math.round((Date.now() - state.startedAt) / 6000) / 10,
      rounds: state.round,
      buildUsd: Number((build?.usd ?? 0).toFixed(4)),
      checkUsd: Number((check?.usd ?? 0).toFixed(4)),
      requests: sum("requests"),
      inputTokens: sum("inputTokens"),
      cacheReadTokens: sum("cacheReadTokens"),
      cacheWriteTokens: sum("cacheWriteTokens"),
      outputTokens: sum("outputTokens"),
    };
    this.store.history(line);
    await this.api
      .learned(state.claim.buildId, {
        ...(state.learned ?? { parts: [], used: [] }),
        minutes: line.minutes,
        usd: line.buildUsd + line.checkUsd,
      })
      .catch((error: unknown) => this.log(`${state.handle} library: ${safeError(error)}`));
    delete state.learned;
    this.log(
      `${state.handle} ${outcome}: ${line.minutes} minutes, $${(line.buildUsd + line.checkUsd).toFixed(2)}, ${line.requests} model requests`,
    );
  }

  private async freePort(): Promise<number> {
    const taken = new Set(this.store.load().map((state) => state.port));
    for (let port = this.config.portStart; port < this.config.portStart + 500; port++) {
      if (taken.has(port)) continue;
      const free = await new Promise<boolean>((resolve) => {
        const server = createServer();
        server.once("error", () => resolve(false));
        server.listen(port, this.config.bindAddress, () => server.close(() => resolve(true)));
      });
      if (free) return port;
    }
    throw new RunnerError("No free port for the private link.");
  }

  // ---- Links: reveal, close, and keeping finished apps up ---------------------------------------

  private async links(): Promise<void> {
    const upkeep = this.ticks++ % 6 === 0;
    if (upkeep) void this.background("alive", () => this.reportAlive());
    for (const state of this.hosted.values()) {
      if (state.stage === "closing") void this.background(state.handle, () => this.takeDown(state));
      else if (upkeep) void this.background(state.handle, () => this.keepUp(state));
    }
    const { open, close } = await this.api.reveals();
    for (const { buildId } of close) {
      const handle = handleFor(buildId);
      const building = this.active.get(handle);
      if (building) building.stop.abort("close" satisfies StopReason);
      const state = this.hosted.get(handle);
      if (!state) {
        // Nothing saved here for it (a failed build, or a lost folder). Make sure, then say so.
        if (!building) void this.background(handle, () => this.confirmGone(handle, buildId));
        continue;
      }
      if (state.stage !== "closing") {
        state.stage = "closing";
        this.store.save(state);
        await this.sandboxFor(handle).lockDoor();
        this.log(`${handle} public door is locked`);
      }
      void this.background(handle, () => this.takeDown(state));
    }
    for (const { buildId } of open) {
      const state = this.hosted.get(handleFor(buildId));
      // Not held up by upkeep of the same build, which can be waiting for an answer from outside.
      if (state?.stage === "hosted")
        void this.background(`${state.handle} door`, () => this.reveal(state));
    }
  }

  /** One job at a time per build, without holding up the others. */
  private background(handle: string, work: () => Promise<void>): Promise<void> {
    const running = this.busy.get(handle);
    if (running) return running;
    const job = work()
      .catch((error: unknown) => this.log(`${handle} links: ${safeError(error)} (will try again)`))
      .finally(() => this.busy.delete(handle));
    this.busy.set(handle, job);
    return job;
  }

  /** The address is already warm, so this only has to unlock the door and tell the site. */
  private async reveal(state: BuildState): Promise<void> {
    const seenAt = Date.now();
    if (!state.revealed) {
      state.revealed = true;
      this.store.save(state);
      if (!state.warm)
        this.log(
          `${state.handle} reveal asked for, but the public address is NOT WARM yet. Share your screen from the private link. The public link is sent as soon as it works.`,
        );
    }
    await this.unlock(state);
    if (await this.sendLink(state, true))
      this.log(
        `${state.handle} public link is open, ${((Date.now() - seenAt) / 1000).toFixed(1)} seconds after the runner saw the reveal`,
      );
  }

  private async unlock(state: BuildState): Promise<void> {
    if (state.stage !== "hosted") return;
    const sandbox = this.sandboxFor(state.handle);
    await sandbox.openDoor();
    // A close can arrive in between, and then locked has to win.
    if ((state.stage as string) !== "hosted") await sandbox.lockDoor();
  }

  /** Gives the site the public link, once it is asked for and works. */
  private async sendLink(state: BuildState, again = false): Promise<boolean> {
    if (state.stage !== "hosted" || !state.revealed || !state.warm) return false;
    const url = `https://${state.publicHost}/__open/${state.passcode}`;
    if (url === state.publicUrl && !again) return false;
    await this.api.publicUrl(state.claim.buildId, url);
    if ((state.stage as string) !== "hosted") return false;
    state.publicUrl = url;
    this.store.save(state);
    return true;
  }

  private async keepUp(state: BuildState): Promise<void> {
    const sandbox = this.sandboxFor(state.handle);
    if ((await sandbox.appDataMb()) > MAX_APP_DATA_MB) {
      this.log(`${state.handle} saved more data than allowed; starting it again with empty data`);
      await sandbox.clearAppData();
    }
    await sandbox.startApp();
    if (state.port && state.passcode) await sandbox.startLink(state.port, state.passcode);
    // The link program always starts locked, also after this computer restarted.
    if (state.revealed) await this.unlock(state);
    await this.keepWarm(state, sandbox);
  }

  /** Keeps a public address that answers from outside, long before anyone asks for it. */
  private async keepWarm(state: BuildState, sandbox: SandboxLike): Promise<void> {
    const wasRunning = (await sandbox.state(sandbox.c.tunnel))?.running;
    const host = await sandbox.startTunnel();
    if (!wasRunning || host !== state.publicHost) {
      state.publicHost = host;
      state.tunnelSince = Date.now();
      state.warm = false;
      delete state.silentSince;
      this.log(`${state.handle} has a new public address; waiting until it answers from outside`);
    }
    const answer = await this.outside.door(host);
    if (state.stage !== "hosted") return;
    const now = Date.now();
    if (answer) {
      delete state.silentSince;
      if (!state.warm) {
        state.warm = true;
        const minutes = ((now - (state.tunnelSince ?? now)) / MINUTE).toFixed(1);
        this.log(
          `${state.handle} public address is WARM: it answers from outside, ${answer}, ${minutes} minutes after it was made`,
        );
      }
    } else {
      if (state.warm) state.silentSince ??= now;
      const dead = state.silentSince
        ? now - state.silentSince > SILENT_ADDRESS_MS
        : now - (state.tunnelSince ?? now) > NEW_ADDRESS_MS;
      if (!dead) return this.store.save(state);
      if (state.warm) this.log(`${state.handle} public address is NOT WARM: it stopped answering`);
      state.warm = false;
      // When this computer itself is offline, the same address comes back with the connection.
      if (await this.outside.online()) {
        this.log(`${state.handle} replacing the public address`);
        await sandbox.stopTunnel();
      } else if (state.silentSince) {
        state.silentSince = now;
      }
    }
    if ((state.stage as string) !== "hosted") return;
    this.store.save(state);
    // Through the same queue as a reveal, so the two never send at the same moment.
    await this.background(`${state.handle} door`, async () => {
      if (await this.sendLink(state)) this.log(`${state.handle} public link sent to the site`);
    });
  }

  /** Looks at every finished demo the way a visitor would, and tells the site what it saw. */
  private async reportAlive(): Promise<void> {
    const demos = await Promise.all(
      [...this.hosted.values()]
        .filter((state) => state.stage === "hosted" && state.port)
        .map(async (state) => ({
          buildId: state.claim.buildId,
          ok: await fetch(`http://${this.config.bindAddress}:${state.port}/healthz`, {
            signal: AbortSignal.timeout(10_000),
          }).then(
            (reply) => reply.status === 200,
            () => false,
          ),
          warm: state.warm === true,
        })),
    );
    await this.api.alive(demos);
  }

  private async confirmGone(handle: string, buildId: string): Promise<void> {
    await this.sandboxFor(handle).destroy();
    await this.api.publicUrl(buildId, null);
    this.log(`${handle} confirmed as removed`);
  }

  /** Link first, then the app, then every copy of the files. */
  private async takeDown(state: BuildState): Promise<void> {
    const sandbox = this.sandboxFor(state.handle);
    await sandbox.lockDoor();
    await sandbox.stopTunnel();
    await sandbox.destroy();
    const { buildId } = state.claim;
    this.store.forget(state);
    if (state.claim.leaseToken !== "lost") {
      await this.api.publicUrl(buildId, null).catch((error: unknown) => {
        if (!(error instanceof SiteError) || !error.permanent) throw error;
      });
    }
    this.store.remove(state.handle);
    this.hosted.delete(state.handle);
    this.log(`${state.handle} removed`);
  }
}
