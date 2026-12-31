import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { connect, createServer } from "node:net";
import path from "node:path";
import type { CheckResult, Claim, Completion, Learned } from "./api";
import { RunnerError } from "./log";

export type Stage =
  | "preparing"
  | "building"
  | "checking"
  | "hosting"
  | "reporting"
  | "hosted"
  | "closing";

/** Everything needed to carry on with a build after a restart. Holds private details: mode 0600. */
export interface BuildState {
  handle: string;
  claim: Claim;
  fileNames: string[];
  stage: Stage;
  round: number;
  startedAt: number;
  /** The round whose build container was started last, and how often it was restarted. */
  startedRound?: number;
  restarts: number;
  checks: CheckResult[];
  completion?: Completion;
  /** Reusable parts this build left, already scanned for the client's data. */
  learned?: Learned;
  /** Set when this is a change to a finished demo, made in a separate copy of it. */
  change?: { id: string; demo: string };
  changeText?: string;
  /** The version before the change is saved, so it can go back if the new one won't start. */
  backedUp?: boolean;
  port?: number;
  passcode?: string;
  /** The site asked for the public link, so the door is open. */
  revealed?: boolean;
  /** The public address, when it was made, since when it is silent, and whether it is ready to use. */
  publicHost?: string;
  tunnelSince?: number;
  silentSince?: number;
  warm?: boolean;
  /** The public link the site has been given. */
  publicUrl?: string;
}

export interface HistoryLine {
  handle: string;
  outcome: string;
  minutes: number;
  rounds: number;
  buildUsd: number;
  checkUsd: number;
  requests: number;
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
}

export class Store {
  private readonly builds: string;

  constructor(readonly dir: string) {
    this.builds = path.join(dir, "builds");
    mkdirSync(this.builds, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
  }

  dirFor(handle: string): string {
    return path.join(this.builds, handle);
  }

  save(state: BuildState): void {
    const dir = this.dirFor(state.handle);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, "state.json");
    writeFileSync(`${file}.tmp`, JSON.stringify(state, null, 2), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  }

  load(): BuildState[] {
    return readdirSync(this.builds)
      .map((handle) => path.join(this.builds, handle, "state.json"))
      .filter((file) => existsSync(file))
      .flatMap((file) => {
        try {
          return [JSON.parse(readFileSync(file, "utf8")) as BuildState];
        } catch {
          // Unreadable (a damaged disk): the site hands the build out again when its lease ends.
          return [];
        }
      });
  }

  saveEvidence(handle: string, name: string, data: Buffer | string): void {
    const dir = path.join(this.dirFor(handle), "evidence");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    writeFileSync(path.join(dir, name), data, { mode: 0o600 });
  }

  /** Drops the prospect's text, results and pictures at once, keeping only what the site must be told. */
  forget(state: BuildState): void {
    this.remove(state.handle);
    state.claim = { ...state.claim, goal: "removed", prd: "", passChecks: ["removed"], files: [] };
    state.fileNames = [];
    state.checks = [];
    delete state.completion;
    delete state.publicUrl;
    this.save(state);
  }

  remove(handle: string): void {
    rmSync(this.dirFor(handle), { recursive: true, force: true });
  }

  /** Time and cost of each build. Numbers only, so it can be kept after a build is closed. */
  history(line: HistoryLine): void {
    appendFileSync(
      path.join(this.dir, "history.jsonl"),
      `${JSON.stringify({ at: new Date().toISOString(), ...line })}\n`,
      { mode: 0o600 },
    );
  }

  /**
   * Makes sure only one runner uses this folder. Holding a socket open, not a process number,
   * means a crash or power cut can never leave a stale lock behind.
   */
  async lock(): Promise<() => void> {
    const file = path.join(this.dir, "runner.sock");
    const taken = await new Promise<boolean>((resolve) => {
      const probe = connect(file, () => resolve(true)).on("error", () => resolve(false));
      probe.on("close", () => probe.destroy());
      probe.unref();
    });
    if (taken) throw new RunnerError(`A runner is already using ${this.dir}.`);
    rmSync(file, { force: true });
    const server = createServer((socket) => socket.destroy());
    await new Promise<void>((resolve, reject) =>
      server.once("error", reject).listen(file, resolve),
    );
    server.unref();
    return () => server.close();
  }
}
