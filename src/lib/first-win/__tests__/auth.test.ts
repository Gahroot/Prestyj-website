import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// These load whole routes, or wait on a database, on machines that may be busy.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const cookieValue = vi.hoisted(() => ({ current: undefined as string | undefined }));
const touched = vi.hoisted(() => vi.fn());

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => (cookieValue.current ? { value: cookieValue.current } : undefined),
  }),
}));
// Any use of the database means a guard let someone through.
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_target, name) => {
        touched(name);
        throw new Error("database reached");
      },
    },
  ),
}));

const params = { params: Promise.resolve({ id: "b", buildId: "b", fileId: "f", changeId: "c" }) };
const request = (headers: Record<string, string> = {}, body?: string) =>
  new NextRequest("http://localhost/api/first-win", {
    method: body === undefined ? "GET" : "POST",
    headers,
    ...(body === undefined ? {} : { body }),
  });

const RUNNER_ROUTES = {
  claim: () => import("@/app/api/first-win/runner/claim/route"),
  reveals: () => import("@/app/api/first-win/runner/reveals/route"),
  heartbeat: () => import("@/app/api/first-win/runner/[buildId]/heartbeat/route"),
  complete: () => import("@/app/api/first-win/runner/[buildId]/complete/route"),
  "public-url": () => import("@/app/api/first-win/runner/[buildId]/public-url/route"),
  file: () => import("@/app/api/first-win/runner/[buildId]/files/[fileId]/route"),
  library: () => import("@/app/api/first-win/runner/library/route"),
  alive: () => import("@/app/api/first-win/runner/alive/route"),
  "claim a change": () => import("@/app/api/first-win/runner/changes/claim/route"),
  "report a change": () => import("@/app/api/first-win/runner/changes/[changeId]/route"),
  "a change's file": () =>
    import("@/app/api/first-win/runner/changes/[changeId]/files/[fileId]/route"),
};
type Handler = (request: NextRequest, context: typeof params) => Promise<Response>;
const handlerOf = (route: object) =>
  Object.entries(route).find(([key]) => key === "GET" || key === "POST")![1] as Handler;

beforeEach(() => {
  touched.mockClear();
  cookieValue.current = undefined;
  vi.stubEnv("FIRST_WIN_RUNNER_TOKEN", "right-token");
  vi.stubEnv("CRON_SECRET", "cron-secret");
  vi.stubEnv("ADMIN_SECRET", "admin-secret");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("runner routes", () => {
  it.each(Object.entries(RUNNER_ROUTES))("%s needs the runner token", async (_name, load) => {
    const handler = handlerOf(await load());
    for (const authorization of ["", "Bearer wrong", "right-token", "Bearer right-token2"]) {
      const response = await handler(
        request({ authorization, "x-lease-token": "x" }, "{}"),
        params,
      );
      expect(response.status).toBe(401);
    }
    vi.stubEnv("FIRST_WIN_RUNNER_TOKEN", "");
    expect((await handler(request({ authorization: "Bearer " }, "{}"), params)).status).toBe(401);
    expect(touched).not.toHaveBeenCalled();
  });

  it("lets the right token through", async () => {
    vi.stubEnv("FIRST_WIN_BUILDS_ENABLED", "false");
    const { POST } = await RUNNER_ROUTES.claim();
    const headers = { authorization: "Bearer right-token" };
    expect((await POST(request(headers, "{}"))).status).toBe(400);
    // Switched off: nothing is handed out, whatever is waiting.
    expect((await POST(request(headers, '{"runnerId":"r"}'))).status).toBe(204);
  });
});

describe("admin and clean-up routes", () => {
  it("every admin button needs the admin session", async () => {
    const { POST } = await import("@/app/api/admin/first-win/[id]/route");
    for (const action of ["reveal", "close", "retry", "cancel", "delete_files"]) {
      for (const value of [undefined, "wrong"]) {
        cookieValue.current = value;
        const response = await POST(request({}, JSON.stringify({ action })), params);
        expect(response.status).toBe(401);
      }
    }
    expect(touched).not.toHaveBeenCalled();
    cookieValue.current = "admin-secret";
    expect((await POST(request({}, '{"action":"drop"}'), params)).status).toBe(400);
  });

  it("the admin page sends strangers to sign in before reading anything", async () => {
    const { default: Page } = await import("@/app/admin/first-win/page");
    await expect(Page()).rejects.toThrow("NEXT_REDIRECT");
    expect(touched).not.toHaveBeenCalled();
  });

  it.each([
    ["demo list", () => import("@/app/api/first-win/demos/route")],
    ["business records", () => import("@/app/api/first-win/business/route")],
  ])("the %s needs the admin password", async (_name, load) => {
    const { GET, POST } = await load();
    for (const authorization of ["", "Bearer wrong", "Bearer right-token", "admin-secret"]) {
      expect((await GET(request({ authorization }))).status).toBe(401);
      const body = JSON.stringify({ id: "b", action: "reveal" });
      expect((await POST(request({ authorization }, body))).status).toBe(401);
    }
    vi.stubEnv("ADMIN_SECRET", "");
    expect((await GET(request({ authorization: "Bearer " }))).status).toBe(401);
    expect(touched).not.toHaveBeenCalled();
  });

  it("the clean-up needs CRON_SECRET", async () => {
    const { GET } = await import("@/app/api/first-win/cron/route");
    expect((await GET(request())).status).toBe(401);
    expect((await GET(request({ authorization: "Bearer no" }))).status).toBe(401);
    expect(touched).not.toHaveBeenCalled();
  });
});

describe("prospect routes", () => {
  it("refuse changes sent from another site", async () => {
    const { POST } = await import("@/app/api/first-win/answer/route");
    const response = await POST(request({ "sec-fetch-site": "cross-site" }, "{}"));
    expect(response.status).toBe(403);
    expect(touched).not.toHaveBeenCalled();
  });
});
