import { NextRequest, NextResponse } from "next/server";
import { contactSchema, TEXT_CONSENT_WORDING } from "@/lib/validations/contact-schemas";

const API_BASE_URL = "https://backend-api-production-b536.up.railway.app";

export const runtime = "nodejs";

/**
 * Generic contact form submission.
 *
 * Posts to the CRM, which stores it and alerts the team. It never triggers a
 * call or text. Permission to text is passed on only when the box was ticked.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid input", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const data = parsed.data;

  // Honeypot tripped: accept without forwarding to the CRM.
  if (data.website && data.website.length > 0) {
    return NextResponse.json({ success: true, message: "Thanks, we'll be in touch." });
  }

  try {
    const crmResponse = await fetch(`${API_BASE_URL}/api/v1/p/demo/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: data.name,
        email: data.email,
        phone_number: data.phone || null,
        message: data.message,
        page: "prestyj.com/contact",
        text_consent_wording: data.textConsent ? TEXT_CONSENT_WORDING : null,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!crmResponse.ok) {
      console.error("[contact] CRM rejected submission", crmResponse.status);
      return NextResponse.json(
        { error: "Failed to submit. Please email us directly." },
        { status: 502 },
      );
    }
  } catch (err) {
    console.error("[contact] submission failed:", err);
    return NextResponse.json(
      { error: "Failed to submit. Please email us directly." },
      { status: 502 },
    );
  }

  return NextResponse.json({
    success: true,
    message: "Thanks, we'll be in touch shortly.",
  });
}
