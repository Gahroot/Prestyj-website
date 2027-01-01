import { describe, expect, it } from "vitest";

import { attributionFor, bookingNotes } from "@/components/booking/book-demo-client";
import { qualificationFormSchema } from "@/lib/validations/form-schemas";

const question = "Why do our rent records and accounts never match?";
const input = { firstName: "Test", email: "test@example.com", workflow: "", question };

describe("booking question", () => {
  it("reaches the booking notes but never the analytics parameters", () => {
    const data = qualificationFormSchema.parse({ ...input, firmType: "family-office" });
    expect(bookingNotes(data, null)).toContain(question);
    expect(JSON.stringify(attributionFor(data, null, null))).not.toContain("rent records");
  });

  it("is optional and limited in length", () => {
    const base = { ...input, firmType: "owner-operator" };
    expect(qualificationFormSchema.safeParse({ ...base, question: "" }).success).toBe(true);
    expect(qualificationFormSchema.safeParse({ ...base, question: "x".repeat(1001) }).success).toBe(
      false,
    );
  });

  it("asks client firms for their size, and family offices for nothing extra", () => {
    const client = { ...input, firmType: "client-services" };
    expect(qualificationFormSchema.safeParse(client).success).toBe(false);
    expect(qualificationFormSchema.safeParse({ ...client, companySize: "10-49" }).success).toBe(
      true,
    );
  });
});
