/**
 * Runs against a throwaway local Postgres only:
 * FIRST_WIN_TEST_DATABASE_URL=postgresql://…@127.0.0.1:PORT/db npx vitest run src/lib/first-win
 */
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// These load whole routes, or wait on a database, on machines that may be busy.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const url = process.env.FIRST_WIN_TEST_DATABASE_URL ?? "";
const local = /@(?:127\.0\.0\.1|localhost):/.test(url);
if (local) process.env.DATABASE_URL = url;

type Email = { subject: string; text: string };
const emails = vi.hoisted(() => vi.fn<(email: Email) => Promise<{ error: null }>>());
vi.mock("@/lib/resend", () => ({ getResend: () => ({ emails: { send: emails } }) }));

describe.runIf(local)("first win against Postgres", async () => {
  const { prisma } = await import("@/lib/prisma");
  const prospect = await import("@/lib/first-win/prospect");
  const queue = await import("@/lib/first-win/queue");
  const { runAdminAction } = await import("@/lib/first-win/admin");
  const { cleanUp } = await import("@/lib/first-win/cleanup");
  const { checkFile } = await import("@/lib/first-win/files");
  const { briefOf } = await import("@/lib/first-win/record");
  const { prospectView } = await import("@/lib/first-win/view");
  const { withinLimit } = await import("@/lib/first-win/rate-limit");
  const { ANSWERS, CONTACT } = await import("./fixtures");
  const { pendingTurn } = await import("@/lib/first-win/interview");
  const { turnsOf } = await import("@/lib/first-win/record");

  const now = new Date();
  const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000);
  const minutes = (count: number) => new Date(now.getTime() + count * 60_000);
  /** Cal.com as a table of bookings. */
  const calendar = new Map<
    string,
    { email: string; start: Date; status: string; movedTo?: string }
  >();
  const crm = vi.fn();

  const claim = (runnerId = "runner", at = now) => queue.claimNextBuild(runnerId, { now: at });

  beforeEach(async () => {
    await prisma.firstWinBuild.deleteMany();
    await prisma.firstWinPart.deleteMany();
    await prisma.businessEntry.deleteMany();
    await prisma.firstWinRateLimit.deleteMany();
    emails.mockReset().mockResolvedValue({ error: null });
    crm.mockClear();
    calendar.clear();
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("CAL_API_KEY", "stub");
    vi.stubEnv("FIRST_WIN_BUILDS_ENABLED", "true");
    vi.stubEnv("FIRST_WIN_MAX_BUILDS_PER_DAY", "3");
    vi.stubGlobal("fetch", async (target: string, init?: RequestInit) => {
      if (target.endsWith("/demo/contact")) {
        crm(JSON.parse(String(init?.body)));
        return Response.json({});
      }
      const uid = target.split("/").at(-1) ?? "";
      const booking = calendar.get(uid);
      if (!booking) return new Response("", { status: 404 });
      return Response.json({
        data: {
          uid,
          status: booking.status,
          start: booking.start.toISOString(),
          rescheduledToUid: booking.movedTo,
          eventType: { slug: "30min" },
          hosts: [{ username: "nolan-grout-x0fgn8" }],
          attendees: [{ email: booking.email }],
        },
      });
    });
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  });

  async function filesReady(email: string, sendFile = true) {
    const { token, build } = await prospect.startBuild();
    let current = build;
    for (let turn = pendingTurn(turnsOf(current)); turn; turn = pendingTurn(turnsOf(current))) {
      const input = { answer: ANSWERS[turn.topic], turn: turnsOf(current).length };
      current = await prospect.answerQuestion(current, input, "ip");
    }
    current = (await prospect.saveContact(current, { ...CONTACT, email }, {}, "ip")).build;
    const brief = briefOf(current)!;
    current = await prospect.confirmBrief(current, brief);
    current = await prospect.saveSoftware(current, [
      { name: "Excel", role: "current", exports: "" },
    ]);
    const data = Buffer.from(`tenant,owed\n${email},100`);
    const checked = checkFile("rent.csv", data);
    if (!checked.ok) throw new Error("fixture");
    if (sendFile) {
      current = await prospect.addFile(current, checked.file, data, "open balances");
    }
    return { token, data, build: await prospect.finishFiles(current) };
  }

  async function booked(name: string, start: Date) {
    const email = `sam@${name}.test`;
    const ready = await filesReady(email);
    calendar.set(`booking-${name}`, { email, start, status: "accepted" });
    const result = await prospect.reportBooking(ready.build, `booking-${name}`);
    return { ...ready, ...result };
  }

  const results = (checks: string[], pass = true) =>
    checks.map((check) => ({ check, pass, evidence: "seen on screen" }));
  const status = async (id: string) =>
    (await prisma.firstWinBuild.findUniqueOrThrow({ where: { id } })).status;

  it("queues a verified booking once, tells Nolan and sends the lead without a call or text", async () => {
    const one = await booked("one", inDays(3));
    expect(one).toMatchObject({ newlyBooked: true, message: null });
    expect(one.build.status).toBe("booked");
    const again = await prospect.reportBooking(one.build, "booking-one");
    expect(again.newlyBooked).toBe(false);
    expect(emails).toHaveBeenCalledTimes(1);
    expect(crm).toHaveBeenCalledTimes(1);
    expect(crm.mock.calls[0]![0]).toMatchObject({
      page: "prestyj.com/first-win",
      phone_number: null,
    });
  });

  it("never queues an unverified booking, and tells Nolan", async () => {
    const { build } = await filesReady("sam@two.test");
    vi.stubEnv("CAL_API_KEY", "");
    const result = await prospect.reportBooking(build, "booking-two");
    expect(result.newlyBooked).toBe(false);
    expect(result.build.status).toBe("files_ready");
    expect(emails.mock.calls[0]![0].text).toContain("CAL_API_KEY");
    expect(await claim()).toBeNull();

    vi.stubEnv("CAL_API_KEY", "stub");
    calendar.set("booking-two", { email: "other@two.test", start: inDays(2), status: "accepted" });
    const mismatch = await prospect.reportBooking(result.build, null);
    expect(mismatch.build.status).toBe("files_ready");
  });

  it("gives one build to one of two runners claiming together", async () => {
    await booked("race", inDays(2));
    for (let round = 0; round < 5; round++) {
      const claims = await Promise.all([claim("a"), claim("b"), claim("c")]);
      expect(claims.filter(Boolean)).toHaveLength(1);
      await prisma.firstWinBuild.updateMany({ data: { status: "booked", attempt: 0 } });
    }
  });

  it("takes the earliest call first and gives two runners different builds", async () => {
    const late = await booked("late", inDays(5));
    const soon = await booked("soon", inDays(1));
    const first = await claim("a");
    expect(first?.buildId).toBe(soon.build.id);
    expect((await claim("b"))?.buildId).toBe(late.build.id);
  });

  it("stops at the daily cap and when switched off", async () => {
    await booked("cap1", inDays(1));
    await booked("cap2", inDays(2));
    vi.stubEnv("FIRST_WIN_BUILDS_ENABLED", "yes");
    expect(await claim()).toBeNull();
    vi.stubEnv("FIRST_WIN_BUILDS_ENABLED", "true");
    vi.stubEnv("FIRST_WIN_MAX_BUILDS_PER_DAY", "1");
    const claims = await Promise.all([claim("a"), claim("b")]);
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect(await claim("c")).toBeNull();
  });

  it("requeues an expired lease once, then fails and emails Nolan", async () => {
    const { build } = await booked("lease", inDays(2));
    const first = await claim("a");
    const old = first!.leaseToken;
    // The runner checks in at once, which gives it the full 15 minutes.
    expect(await queue.heartbeat(build.id, old, { stage: "x" }, minutes(1))).not.toBeNull();
    expect(await queue.heartbeat(build.id, old, { stage: "x" }, minutes(14))).toEqual({
      cancel: false,
    });
    // The heartbeat extended it to 29 minutes.
    expect(await claim("b", minutes(28))).toBeNull();
    expect(await queue.heartbeat(build.id, old, { stage: "x" }, minutes(30))).toBeNull();
    const second = await claim("b", minutes(30));
    expect(second).toMatchObject({ buildId: build.id, attempt: 2 });
    expect(await queue.heartbeat(build.id, old, { stage: "x" }, minutes(31))).toBeNull();
    expect(await queue.readFile(build.id, first!.files[0]!.id, old, minutes(31))).toBe("lease");
    const late = { status: "ready" as const, summary: "", checks: results(first!.passChecks) };
    expect(await queue.completeBuild(build.id, old, late)).toEqual({ ok: false, reason: "lease" });

    emails.mockClear();
    expect(await claim("c", minutes(60))).toBeNull();
    expect(await status(build.id)).toBe("failed");
    expect(emails.mock.calls[0]![0].subject).toContain("failed");
  });

  it("frees a claim within minutes when the runner never got the reply", async () => {
    const { build } = await booked("lost", inDays(2));
    await claim("a");
    expect(await claim("a", minutes(1))).toBeNull();
    expect(await claim("a", minutes(3))).toMatchObject({ buildId: build.id, attempt: 2 });
  });

  it("serves exact bytes, refuses an unproven 'ready', then reveals and closes", async () => {
    const { build, data, token } = await booked("full", inDays(2));
    const claimed = (await claim("a"))!;
    const { leaseToken, passChecks } = claimed;
    const file = await queue.readFile(build.id, claimed.files[0]!.id, leaseToken);
    if (!file || file === "lease") throw new Error("no file");
    expect(Buffer.from(file.data).equals(data)).toBe(true);

    const ready = { status: "ready" as const, summary: "ok", privateUrl: "http://100.64.0.1:4100" };
    const oneFailed = results(passChecks).map((item, index) => ({ ...item, pass: index > 0 }));
    for (const checks of [oneFailed, results(passChecks).slice(1), []]) {
      const refused = await queue.completeBuild(build.id, leaseToken, { ...ready, checks });
      expect(refused).toMatchObject({ ok: false, reason: "unproven" });
    }
    expect(await status(build.id)).toBe("building");

    emails.mockClear();
    const report = { ...ready, checks: results(passChecks) };
    expect(await queue.completeBuild(build.id, leaseToken, report)).toEqual({
      ok: true,
      status: "ready",
    });
    expect(await queue.completeBuild(build.id, leaseToken, report)).toEqual({
      ok: true,
      status: "ready",
    });
    expect(emails).toHaveBeenCalledTimes(1);

    // The prospect sees nothing about it before the call.
    const seen = JSON.stringify(prospectView((await prospect.findBuild(token))!));
    expect(seen).not.toMatch(/100\.64|seen on screen|"ready"|runner/);

    expect(await queue.setPublicUrl(build.id, "https://early.test")).toBe("refused");
    expect(await runAdminAction(build.id, "reveal")).toBe("ok");
    expect(await queue.revealRequests("a")).toEqual({ open: [{ buildId: build.id }], close: [] });
    expect(await queue.revealRequests("other")).toEqual({ open: [], close: [] });
    expect(await queue.setPublicUrl(build.id, "https://live.test/x")).toBe("ok");
    expect(await status(build.id)).toBe("revealed");
    expect(await runAdminAction(build.id, "close")).toBe("ok");
    expect((await queue.revealRequests("a")).close).toHaveLength(1);
    expect(await queue.setPublicUrl(build.id, null)).toBe("ok");
    expect(await runAdminAction(build.id, "reveal")).toBe("refused");
  });

  it("builds with sample data when no files were sent, then removes it a month after the call", async () => {
    const email = "sam@nofiles.test";
    const { build } = await filesReady(email, false);
    expect(await claim()).toBeNull();
    calendar.set("booking-nofiles", { email, start: inDays(1), status: "accepted" });
    await prospect.reportBooking(build, "booking-nofiles");
    expect(emails.mock.lastCall![0].text).toContain("sample data");
    const claimed = (await claim("a"))!;
    expect(claimed).toMatchObject({ buildId: build.id, files: [] });
    expect(claimed.prd).toContain("sample data");
    await queue.completeBuild(build.id, claimed.leaseToken, {
      status: "ready",
      summary: "",
      checks: results(claimed.passChecks),
    });
    await cleanUp(inDays(30));
    expect(await status(build.id)).toBe("ready");
    await cleanUp(inDays(32));
    expect(await status(build.id)).toBe("expired");
    expect((await queue.revealRequests("a")).close).toEqual([{ buildId: build.id }]);
  });

  it("follows a moved call and drops a cancelled one when claiming", async () => {
    const moved = await booked("moved", inDays(1));
    const other = await booked("other", inDays(2));
    calendar.get("booking-moved")!.movedTo = "booking-new";
    calendar.set("booking-new", { email: "sam@moved.test", start: inDays(4), status: "accepted" });
    expect((await claim())?.buildId).toBe(other.build.id);

    calendar.get("booking-new")!.status = "cancelled";
    expect(await claim()).toBeNull();
    expect(await status(moved.build.id)).toBe("files_ready");
  });

  it("gives each company one free build, even when two book together", async () => {
    const a = await filesReady("a@same.test");
    const b = await filesReady("b@same.test");
    for (const [uid, email] of [
      ["booking-a", "a@same.test"],
      ["booking-b", "b@same.test"],
    ] as const) {
      calendar.set(uid, { email, start: inDays(2), status: "accepted" });
    }
    const done = await Promise.all([
      prospect.reportBooking(a.build, "booking-a"),
      prospect.reportBooking(b.build, "booking-b"),
    ]);
    expect(done.map((item) => item.build.status).sort()).toEqual(["booked", "not_a_fit"]);
  });

  it("applies a double click once and keeps the file limit", async () => {
    const { build } = await prospect.startBuild();
    const input = { answer: "property", turn: 1 };
    const twice = await Promise.allSettled([
      prospect.answerQuestion(build, input, "ip"),
      prospect.answerQuestion(build, input, "ip"),
    ]);
    expect(twice.map((item) => item.status).sort()).toEqual(["fulfilled", "rejected"]);

    const ready = await filesReady("sam@files.test");
    const open = await prospect.stepBack(ready.build);
    const uploads = await Promise.allSettled(
      ["1", "2", "3", "4"].map((value) => {
        const data = Buffer.from(`a,b\n${value},1`);
        const checked = checkFile(`${value}.csv`, data);
        if (!checked.ok) throw new Error("fixture");
        return prospect.addFile(open, checked.file, data, "");
      }),
    );
    expect(uploads.filter((item) => item.status === "fulfilled")).toHaveLength(2);
  });

  it("deletes expired files, asks the runner to remove its copy and stops a build in progress", async () => {
    const { build } = await booked("old", inDays(40));
    const claimed = (await claim("a"))!;
    await queue.completeBuild(build.id, claimed.leaseToken, {
      status: "ready",
      summary: "",
      checks: results(claimed.passChecks),
    });
    const running = await booked("running", inDays(2));
    const second = (await claim("a"))!;
    expect(await runAdminAction(running.build.id, "delete_files")).toBe("ok");
    expect(await queue.heartbeat(running.build.id, second.leaseToken, { stage: "x" })).toEqual({
      cancel: true,
    });

    await cleanUp(inDays(27));
    expect(await prisma.firstWinFile.count()).toBe(1);
    await cleanUp(inDays(29));
    expect(await prisma.firstWinFile.count()).toBe(0);
    expect(await status(build.id)).toBe("expired");
    expect((await queue.revealRequests("a")).close).toEqual([{ buildId: build.id }]);
  });

  it("only reaches a request through its own cookie", async () => {
    const mine = await filesReady("sam@mine.test");
    const { GET } = await import("@/app/api/first-win/session/route");
    const get = async (cookie: string) =>
      (
        await GET(
          new NextRequest("http://localhost/api/first-win/session", { headers: { cookie } }),
        )
      ).json();
    expect((await get(`pj_first_win=${mine.token}`)).view.step).toBe("booking");
    for (const guess of [mine.build.id, mine.build.tokenHash, "x"]) {
      expect((await get(`pj_first_win=${guess}`)).view.step).toBe("interview");
    }
    const theirs = await prospect.stepBack((await filesReady("sam@theirs.test")).build);
    await prospect.removeFile(theirs, mine.build.files[0]!.id);
    expect(await prisma.firstWinFile.count({ where: { buildId: mine.build.id } })).toBe(1);
  });

  it("sends each change to its own client's demo, one at a time, and keeps both apart", async () => {
    const changes = await import("@/lib/first-win/changes");
    const { listDemos, saveAlive } = await import("@/lib/first-win/demos");
    const ids: string[] = [];
    for (const name of ["abc", "xyz"]) {
      const { build } = await booked(name, inDays(2));
      expect(await changes.requestChange(build.id, `early change for ${name}`)).toBe("ok");
      const job = (await claim("r"))!;
      expect(job.buildId).toBe(build.id);
      // Waits for the first version.
      expect(await changes.claimChange({ runnerId: "r", holding: [] })).toBeNull();
      await queue.completeBuild(job.buildId, job.leaseToken, {
        status: "ready",
        summary: "",
        checks: results(job.passChecks),
        privateUrl: "http://127.0.0.1:1",
      });
      ids.push(build.id);
      const early = (await changes.claimChange({ runnerId: "r", holding: [] }))!;
      expect(early).toMatchObject({ buildId: build.id, text: `early change for ${name}` });
      const done = { status: "done" as const, result: "", checks: results(job.passChecks) };
      const failed = { ...done, checks: results(job.passChecks, false) };
      expect(await changes.reportChange(early.changeId, failed)).toBe("unproven");
      expect(await changes.reportChange(early.changeId, done)).toBe("ok");
    }
    const [abc, xyz] = ids as [string, string];

    await changes.requestChange(xyz, "blue header");
    await changes.requestChange(xyz, "bigger text");
    await changes.requestChange(abc, "sort by date");
    // Another machine doesn't host these.
    expect(await changes.claimChange({ runnerId: "other", holding: [] })).toBeNull();
    const first = (await changes.claimChange({ runnerId: "r", holding: [] }))!;
    expect(first).toMatchObject({
      buildId: xyz,
      text: "blue header",
      earlier: ["early change for xyz"],
    });
    const holding = [first.changeId];
    const next = (await changes.claimChange({ runnerId: "r", holding }))!;
    expect(next).toMatchObject({ buildId: abc, text: "sort by date" });
    // xyz's second change waits for its first.
    holding.push(next.changeId);
    expect(await changes.claimChange({ runnerId: "r", holding })).toBeNull();
    // A client's files only go to that client's change.
    const theirs = await prisma.firstWinFile.findFirstOrThrow({ where: { buildId: abc } });
    expect(await changes.readChangeFile(first.changeId, theirs.id)).toBeNull();
    expect(await changes.readChangeFile(next.changeId, theirs.id)).not.toBeNull();
    // Lost by a restart: handed out again.
    const again = await changes.claimChange({ runnerId: "r", holding: [next.changeId] });
    expect(again?.changeId).toBe(first.changeId);

    // Only the machine that hosts a demo can say it is up.
    const up = [{ buildId: abc, ok: true, warm: true }];
    await saveAlive({ runnerId: "other", demos: up });
    expect((await listDemos()).every((demo) => !demo.ready)).toBe(true);
    await saveAlive({ runnerId: "r", demos: up });
    const demos = await listDemos();
    expect(demos.find((demo) => demo.id === abc)?.ready).toBe(true);
    expect(demos.find((demo) => demo.id === xyz)?.ready).toBe(false);

    await runAdminAction(xyz, "close");
    expect(await changes.reportChange(first.changeId, { status: "working", stage: "x" })).toBe(
      "lost",
    );
    expect(await changes.requestChange(xyz, "too late now")).toBe("refused");
    expect((await listDemos()).some((demo) => demo.id === abc)).toBe(true);
  });

  it("keeps what was learned after the demo and files are gone", async () => {
    const library = await import("@/lib/first-win/library");
    const records = await import("@/lib/first-win/business");
    const { build } = await booked("learn", inDays(1));
    const job = (await claim("r"))!;
    await queue.completeBuild(job.buildId, job.leaseToken, {
      status: "ready",
      summary: "",
      checks: results(job.passChecks),
      privateUrl: "http://127.0.0.1:1",
    });
    const part = {
      name: "Late list",
      solves: "Who is late",
      how: "Give it rows",
      files: [{ path: "index.js", text: "1" }],
    };
    const leak = { ...part, name: "Leaky", how: `Made for ${CONTACT.company}` };
    const facts = { buildId: build.id, minutes: 12, usd: 3, used: [] };
    await library.saveLearned({ ...facts, parts: [part, leak] });
    await library.saveLearned({ ...facts, parts: [part] });
    const parts = await library.listParts();
    expect(parts.map((item) => item.name)).toEqual(["Late list"]);
    // Nothing reaches another client's build until it is approved.
    expect(await library.approvedParts()).toEqual([]);
    await library.judgePart(parts[0]!.id, "approved");
    expect(await library.approvedParts()).toHaveLength(1);

    await prisma.firstWinBuild.update({
      where: { id: build.id },
      data: { attribution: { pj_utm_source: "facebook", pj_utm_campaign: "ad-report" } },
    });
    await records.saveCall(build.id, { outcome: "won", note: "Bought because it was theirs" });
    await records.saveEntry({ kind: "collected", amount: 20_000, id: build.id });
    await runAdminAction(build.id, "delete_files");
    const after = await records.business(30);
    expect(after.score).toMatchObject({ collected: 20_000, aiCost: 6 });
    expect(after.learned[0]).toMatchObject({
      outcome: "won",
      source: "facebook / ad-report",
      callNotes: ["Bought because it was theirs"],
      software: ["Excel"],
    });
    expect(after.learned[0]?.built).not.toBeNull();
    expect(after.parts).toHaveLength(1);
  });

  it("warns Nolan once when a call is close and the demo isn't ready", async () => {
    const { warnAboutCalls } = await import("@/lib/first-win/demos");
    await booked("soon", minutes(90));
    await booked("later", inDays(2));
    emails.mockClear();
    await warnAboutCalls(now);
    await warnAboutCalls(now);
    expect(emails).toHaveBeenCalledTimes(1);
  });

  it("counts uses in Postgres", async () => {
    const limit = { name: "t", max: 3, seconds: 3600 };
    const uses = await Promise.all(Array.from({ length: 5 }, () => withinLimit(limit, "ip", now)));
    expect(uses.filter(Boolean)).toHaveLength(3);
    const row = await prisma.firstWinRateLimit.findFirstOrThrow();
    expect(row.key).not.toContain("ip");
  });
});
