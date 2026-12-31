import { buildAttributionParams, readFirstTouch, readLastCta } from "@/lib/attribution/first-touch";
import type { ProspectView } from "@/lib/first-win/view";

export type Reply = {
  ok: boolean;
  view?: ProspectView;
  error?: string;
  message?: string | null;
  newLead?: boolean;
  newlyBooked?: boolean;
};

const OFFLINE = "That didn't go through. Check your connection, then try again.";

export async function send(
  path: string,
  body?: unknown,
  method: "GET" | "POST" | "DELETE" = "POST",
): Promise<Reply> {
  const isForm = body instanceof FormData;
  try {
    const response = await fetch(`/api/first-win/${path}`, {
      method,
      ...(body === undefined || isForm ? {} : { headers: { "Content-Type": "application/json" } }),
      ...(body === undefined ? {} : { body: isForm ? body : JSON.stringify(body) }),
    });
    const data = (await response.json().catch(() => ({}))) as Omit<Reply, "ok">;
    return {
      ...data,
      ok: response.ok,
      ...(response.ok || data.error ? {} : { error: OFFLINE }),
    };
  } catch {
    return { ok: false, error: OFFLINE };
  }
}

/** How they found the page. Never includes anything they typed. */
export function attribution(): Record<string, string> {
  try {
    const storage = window.localStorage;
    return buildAttributionParams({
      firstTouch: readFirstTouch(storage),
      lastCta: readLastCta(storage),
    });
  } catch {
    return {};
  }
}
