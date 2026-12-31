import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export interface MockBuild {
  id: string;
  goal: string;
  prd: string;
  passChecks: string[];
  files: { id: string; name: string; mime: string; data: Buffer; sha256?: string }[];
  callAt?: string;
}
export interface MockChange {
  id: string;
  buildId: string;
  text: string;
  status: "queued" | "working" | "done" | "failed";
  result?: string;
  checks?: { check: string; pass: boolean }[];
}
interface Row extends MockBuild {
  status: "booked" | "building" | "ready" | "failed";
  attempt: number;
  runnerId?: string;
  leaseToken?: string;
  leaseUntil: number;
  cancel: boolean;
  reveal: "none" | "open" | "close";
  publicUrls: (string | null)[];
  heartbeats: { stage: string; note?: string }[];
  completions: Record<string, unknown>[];
}

/** A small stand-in for the site's runner API, following first-win-contract.md. */
export class MockSite {
  readonly rows = new Map<string, Row>();
  readonly changes: MockChange[] = [];
  library: unknown[] = [];
  readonly learned: { buildId: string; parts: { name: string }[]; used: string[]; usd: number }[] =
    [];
  alive: { buildId: string; ok: boolean; warm: boolean }[] = [];
  readonly token = "mock-runner-token-0123456789";
  leaseMs = 15 * 60_000;
  /** When set, every request gets this status instead. */
  outage: number | null = null;
  url = "";
  private server?: Server;

  add(build: MockBuild): Row {
    const row: Row = {
      ...build,
      status: "booked",
      attempt: 0,
      leaseUntil: 0,
      cancel: false,
      reveal: "none",
      publicUrls: [],
      heartbeats: [],
      completions: [],
    };
    this.rows.set(build.id, row);
    return row;
  }

  change(buildId: string, text: string): MockChange {
    const change: MockChange = {
      id: `c${this.changes.length + 1}`,
      buildId,
      text,
      status: "queued",
    };
    this.changes.push(change);
    return change;
  }

  async start(port = 0): Promise<this> {
    this.server = createServer((req, res) => {
      void this.handle(req).then(({ status, body }) => {
        const raw = Buffer.isBuffer(body);
        res.writeHead(
          status,
          body === undefined
            ? {}
            : { "content-type": raw ? "application/octet-stream" : "application/json" },
        );
        res.end(body === undefined ? undefined : raw ? body : JSON.stringify(body));
      });
    });
    await new Promise<void>((resolve) => this.server!.listen(port, "127.0.0.1", resolve));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise((resolve) => this.server?.close(resolve));
  }

  private requeueExpired(): void {
    for (const row of this.rows.values()) {
      if (row.status === "building" && row.leaseUntil < Date.now()) {
        row.status = row.attempt < 2 ? "booked" : "failed";
        delete row.leaseToken;
      }
    }
  }

  private async handle(req: IncomingMessage): Promise<{ status: number; body?: unknown }> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = (
      chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}
    ) as Record<string, unknown>;
    if (this.outage) return { status: this.outage };
    if (req.headers.authorization !== `Bearer ${this.token}`) return { status: 401 };
    const parts = (req.url ?? "")
      .replace("/api/first-win/runner/", "")
      .split("/")
      .map(decodeURIComponent);
    this.requeueExpired();

    if (parts[0] === "claim") {
      const row = [...this.rows.values()]
        .filter((r) => r.status === "booked")
        .sort((a, b) => (a.callAt ?? "").localeCompare(b.callAt ?? ""))[0];
      if (!row) return { status: 204 };
      Object.assign(row, {
        status: "building",
        attempt: row.attempt + 1,
        runnerId: body.runnerId,
        leaseToken: randomUUID(),
        leaseUntil: Date.now() + this.leaseMs,
      });
      return {
        status: 200,
        body: {
          buildId: row.id,
          leaseToken: row.leaseToken,
          callAt: row.callAt ?? null,
          attempt: row.attempt,
          goal: row.goal,
          prd: row.prd,
          passChecks: row.passChecks,
          files: row.files.map((f) => ({
            id: f.id,
            name: f.name,
            mime: f.mime,
            bytes: f.data.length,
            sha256: f.sha256 ?? createHash("sha256").update(f.data).digest("hex"),
          })),
        },
      };
    }
    if (parts[0] === "reveals") {
      const mine = [...this.rows.values()].filter((r) => r.runnerId === body.runnerId);
      const pick = (state: string) =>
        mine.filter((r) => r.reveal === state).map((r) => ({ buildId: r.id }));
      return { status: 200, body: { open: pick("open"), close: pick("close") } };
    }
    if (parts[0] === "library") {
      if (req.method === "GET") return { status: 200, body: { parts: this.library } };
      this.learned.push(body as never);
      return { status: 200, body: { ok: true } };
    }
    if (parts[0] === "alive") {
      this.alive = body.demos as typeof this.alive;
      return { status: 200, body: { ok: true } };
    }
    if (parts[0] === "changes" && parts[1] === "claim") {
      for (const c of this.changes)
        if (c.status === "working" && !(body.holding as string[]).includes(c.id))
          c.status = "queued";
      const busy = new Set(
        this.changes.filter((c) => c.status === "working").map((c) => c.buildId),
      );
      const next = this.changes.find(
        (c) =>
          c.status === "queued" &&
          !busy.has(c.buildId) &&
          this.rows.get(c.buildId)?.status === "ready",
      );
      if (!next) return { status: 204 };
      next.status = "working";
      const build = this.rows.get(next.buildId)!;
      return {
        status: 200,
        body: {
          changeId: next.id,
          buildId: next.buildId,
          text: next.text,
          earlier: this.changes
            .filter((c) => c.buildId === next.buildId && c.status === "done")
            .map((c) => c.text),
          goal: build.goal,
          prd: build.prd,
          passChecks: build.passChecks,
          files: [],
        },
      };
    }
    if (parts[0] === "changes") {
      const change = this.changes.find((c) => c.id === parts[1]);
      if (!change || change.status !== "working") return { status: 409 };
      if (body.status !== "working") Object.assign(change, body);
      return { status: 200, body: { ok: true } };
    }
    const row = this.rows.get(parts[0] ?? "");
    if (!row) return { status: 404 };
    if (parts[1] === "public-url") {
      row.publicUrls.push(body.url as string | null);
      row.reveal = "none";
      return { status: 200, body: { ok: true } };
    }
    if (req.headers["x-lease-token"] !== row.leaseToken) return { status: 409 };
    if (parts[1] === "files") {
      const file = row.files.find((f) => f.id === parts[2]);
      return file ? { status: 200, body: file.data } : { status: 404 };
    }
    if (parts[1] === "heartbeat") {
      row.heartbeats.push(body as { stage: string });
      row.leaseUntil = Date.now() + this.leaseMs;
      return { status: 200, body: { ok: true, cancel: row.cancel } };
    }
    if (parts[1] === "complete") {
      const checks = body.checks as { check: string; pass: boolean }[];
      if (
        body.status === "ready" &&
        !row.passChecks.every((c) => checks.some((r) => r.check === c && r.pass))
      )
        return { status: 422 };
      row.completions.push(body);
      row.status = body.status as "ready" | "failed";
      return { status: 200, body: { ok: true } };
    }
    return { status: 404 };
  }
}
