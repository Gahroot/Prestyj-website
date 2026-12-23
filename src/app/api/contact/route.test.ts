import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TEXT_CONSENT_WORDING } from "@/lib/validations/contact-schemas";

import { POST } from "./route";

const crm = vi.fn();
const person = { name: "Dana Reed", email: "dana@example.com", message: "We need leasing help." };

const submit = (values: object) =>
  POST(
    new NextRequest("https://prestyj.com/api/contact", {
      method: "POST",
      body: JSON.stringify({ ...person, ...values }),
    }),
  );
const sent = () => JSON.parse(crm.mock.calls[0]?.[1].body);

beforeEach(() => {
  crm.mockReset().mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", crm);
});
afterEach(() => vi.unstubAllGlobals());

describe("contact form", () => {
  it("reaches the CRM without a phone number", async () => {
    expect((await submit({ phone: "" })).status).toBe(200);
    expect(crm.mock.calls[0]?.[0]).toMatch(/\/api\/v1\/p\/demo\/contact$/);
    expect(sent()).toMatchObject({ ...person, phone_number: null, text_consent_wording: null });
  });

  it("passes on permission only when the box was ticked", async () => {
    await submit({ phone: "+12125550123" });
    expect(sent()).toMatchObject({ phone_number: "+12125550123", text_consent_wording: null });
    crm.mockClear();
    await submit({ phone: "+12125550123", textConsent: true });
    expect(sent().text_consent_wording).toBe(TEXT_CONSENT_WORDING);
  });

  it("refuses a tick without a number, and a half-typed number", async () => {
    expect((await submit({ textConsent: true })).status).toBe(400);
    expect((await submit({ phone: "212555" })).status).toBe(400);
    expect(crm).not.toHaveBeenCalled();
  });

  it("says so when the CRM did not take it", async () => {
    crm.mockResolvedValue(new Response("{}", { status: 422 }));
    expect((await submit({})).status).toBe(502);
  });
});
