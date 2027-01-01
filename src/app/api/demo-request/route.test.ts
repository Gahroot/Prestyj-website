import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { COMPANY_SIZES } from "@/lib/attribution/qualification";

import { POST } from "./route";

const crm = vi.fn();
const data = {
  firstName: "Dana Reed",
  email: "dana@example.com",
  firmType: "other",
  companySize: COMPANY_SIZES[0].value,
  workflow: "fund-operations",
};

const submit = (body: object) =>
  POST(
    new NextRequest("https://prestyj.com/api/demo-request", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  crm.mockReset().mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", crm);
});
afterEach(() => vi.unstubAllGlobals());

describe("book a demo lead", () => {
  it("reaches the CRM through the contact path, which never calls or texts", async () => {
    const response = await submit({ data, attribution: { pj_channel: "direct" } });
    expect(response.status).toBe(200);
    expect(crm.mock.calls[0]?.[0]).toMatch(/\/api\/v1\/p\/demo\/contact$/);
    const sent = JSON.parse(crm.mock.calls[0]?.[1].body);
    expect(sent).toMatchObject({
      name: "Dana Reed",
      email: "dana@example.com",
      phone_number: null,
      page: "prestyj.com/book-demo",
    });
    expect(sent.message).toContain("Workflow: fund-operations");
    expect(sent.message).toContain("pj_channel: direct");
  });

  it("says so when the CRM did not take it", async () => {
    crm.mockResolvedValue(new Response("{}", { status: 422 }));
    expect((await submit({ data })).status).toBe(502);
  });
});
