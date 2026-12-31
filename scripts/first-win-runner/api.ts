import { z } from "zod";
import { RunnerError } from "./log";

/** Raised on 409: another runner has this build now, or it was closed. */
export class LeaseLost extends Error {
  override name = "LeaseLost";
}

export class SiteError extends RunnerError {
  override name = "SiteError";
  constructor(readonly status: number) {
    super(`The site answered ${status}.`);
  }
  /** The same request would get the same answer. */
  get permanent(): boolean {
    return this.status >= 400 && this.status < 500 && ![401, 403, 408, 429].includes(this.status);
  }
}

export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

const FileSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().max(500),
  mime: z.string().max(200),
  bytes: z.number().int().nonnegative().max(MAX_FILE_BYTES),
  sha256: z.string().regex(/^[0-9a-f]{64}$/i),
});
export const ClaimSchema = z.object({
  buildId: z.string().min(1).max(200),
  leaseToken: z.string().min(1).max(500),
  callAt: z.string().nullable(),
  attempt: z.number().int(),
  goal: z.string().min(1).max(100_000),
  prd: z.string().max(500_000),
  passChecks: z.array(z.string().min(1).max(4_000)).min(1).max(20),
  files: z.array(FileSchema).max(MAX_FILES),
});
export type Claim = z.infer<typeof ClaimSchema>;

/** A change the owner asked for on one finished demo. */
const ChangeSchema = ClaimSchema.omit({ leaseToken: true, callAt: true, attempt: true }).extend({
  changeId: z.string().min(1).max(200),
  text: z.string().min(1).max(4_000),
  /** Changes already in the demo, oldest first. */
  earlier: z.array(z.string().min(1).max(4_000)).max(10).default([]),
});
export type ChangeClaim = z.infer<typeof ChangeSchema>;
export type ChangeReport =
  | { status: "working"; stage: string }
  | { status: "done"; result: string; checks: CheckResult[] }
  | { status: "failed"; result: string };
/** A reusable piece of an earlier demo. */
const PartSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().max(200),
  solves: z.string().max(1_000),
  how: z.string().max(4_000),
  files: z.array(
    z.object({ path: z.string().regex(/^(?!.*\.\.)[\w][\w./-]{0,59}$/), text: z.string() }),
  ),
});
export type LibraryPart = z.infer<typeof PartSchema>;
export type NewPart = Omit<LibraryPart, "id">;
export interface Learned {
  parts: NewPart[];
  used: string[];
}

export interface Alive {
  buildId: string;
  ok: boolean;
  warm: boolean;
}

const HeartbeatSchema = z.object({ cancel: z.boolean().default(false) });
const RevealsSchema = z.object({
  open: z.array(z.object({ buildId: z.string() })).default([]),
  close: z.array(z.object({ buildId: z.string() })).default([]),
});
export type Reveals = z.infer<typeof RevealsSchema>;

export interface CheckResult {
  check: string;
  pass: boolean;
  evidence: string;
}
export interface Completion {
  status: "ready" | "failed";
  summary: string;
  checks: CheckResult[];
  privateUrl?: string;
  error?: string;
}
export interface Lease {
  buildId: string;
  leaseToken: string;
}

/** The site's runner API, exactly as written in the shared contract. */
export class SiteApi {
  constructor(
    private readonly siteUrl: string,
    private readonly token: string,
    private readonly runnerId: string,
  ) {}

  private async call(
    route: string,
    init: { body?: unknown; lease?: string } = {},
  ): Promise<Response> {
    const response = await fetch(`${this.siteUrl}/api/first-win/runner/${route}`, {
      method: init.body === undefined ? "GET" : "POST",
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
      headers: {
        authorization: `Bearer ${this.token}`,
        ...(init.lease ? { "x-lease-token": init.lease } : {}),
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
    if (response.status === 409) throw new LeaseLost();
    if (!response.ok) throw new SiteError(response.status);
    return response;
  }

  private static id(value: string): string {
    if (value === "." || value === "..") throw new RunnerError("The site sent an unusable id.");
    return encodeURIComponent(value);
  }

  async claim(): Promise<Claim | null> {
    const response = await this.call("claim", { body: { runnerId: this.runnerId } });
    if (response.status === 204) return null;
    const parsed = ClaimSchema.safeParse(await response.json());
    if (!parsed.success) throw new RunnerError("The site sent a build this runner cannot read.");
    return parsed.data;
  }

  async file(lease: Lease, fileId: string): Promise<Buffer> {
    const route = `${SiteApi.id(lease.buildId)}/files/${SiteApi.id(fileId)}`;
    return this.download(await this.call(route, { lease: lease.leaseToken }));
  }

  async changeFile(changeId: string, fileId: string): Promise<Buffer> {
    return this.download(
      await this.call(`changes/${SiteApi.id(changeId)}/files/${SiteApi.id(fileId)}`),
    );
  }

  /** `holding`: changes still being worked on here, so the site hands out lost ones again. */
  async claimChange(holding: string[]): Promise<ChangeClaim | null> {
    const response = await this.call("changes/claim", {
      body: { runnerId: this.runnerId, holding },
    });
    if (response.status === 204) return null;
    const parsed = ChangeSchema.safeParse(await response.json());
    if (!parsed.success) throw new RunnerError("The site sent a change this runner cannot read.");
    return parsed.data;
  }

  async reportChange(changeId: string, report: ChangeReport): Promise<void> {
    await this.call(`changes/${SiteApi.id(changeId)}`, { body: report });
  }

  async library(): Promise<LibraryPart[]> {
    const body: unknown = await (await this.call("library")).json();
    return z.object({ parts: z.array(PartSchema) }).parse(body).parts;
  }

  /** What a build cost, and the reusable parts it left. */
  async learned(buildId: string, facts: Learned & { minutes: number; usd: number }): Promise<void> {
    await this.call("library", { body: { buildId, ...facts } });
  }

  /** What this machine just saw of each finished demo. */
  async alive(demos: Alive[]): Promise<void> {
    await this.call("alive", { body: { runnerId: this.runnerId, demos } });
  }

  private async download(response: Response): Promise<Buffer> {
    if (Number(response.headers.get("content-length") ?? 0) > MAX_FILE_BYTES) {
      throw new RunnerError("A file is larger than allowed.");
    }
    return Buffer.from(await response.arrayBuffer());
  }

  async heartbeat(lease: Lease, stage: string, note?: string): Promise<{ cancel: boolean }> {
    const response = await this.call(`${SiteApi.id(lease.buildId)}/heartbeat`, {
      lease: lease.leaseToken,
      body: { stage, ...(note ? { note } : {}) },
    });
    return HeartbeatSchema.parse(await response.json());
  }

  async complete(lease: Lease, result: Completion): Promise<void> {
    await this.call(`${SiteApi.id(lease.buildId)}/complete`, {
      lease: lease.leaseToken,
      body: result,
    });
  }

  async reveals(): Promise<Reveals> {
    const response = await this.call("reveals", { body: { runnerId: this.runnerId } });
    return RevealsSchema.parse(await response.json());
  }

  async publicUrl(buildId: string, url: string | null): Promise<void> {
    await this.call(`${SiteApi.id(buildId)}/public-url`, { body: { url } });
  }
}
