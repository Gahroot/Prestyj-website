import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** A message for the person at the keyboard. */
export class Stop extends Error {}

function settings(): { site: string; secret: string } {
  const file = path.join(__dirname, "..", ".env.demos");
  const saved = Object.fromEntries(
    (existsSync(file) ? readFileSync(file, "utf8") : "")
      .split("\n")
      .map((line) => /^([A-Z_]+)=(.*)$/.exec(line.trim()))
      .flatMap((match) => (match ? [[match[1], match[2]?.replace(/^["']|["']$/g, "")]] : [])),
  ) as Record<string, string | undefined>;
  const site = process.env.DEMOS_SITE_URL ?? saved.DEMOS_SITE_URL;
  const secret = process.env.DEMOS_ADMIN_SECRET ?? saved.ADMIN_SECRET;
  if (!site || !secret) throw new Stop("Add DEMOS_SITE_URL and ADMIN_SECRET to .env.demos first.");
  return { site: site.replace(/\/$/, ""), secret };
}

/** Reads, or writes when there is a body, as the owner. */
export async function ownerApi<T>(route: string, body?: object): Promise<T> {
  const { site, secret } = settings();
  const response = await fetch(`${site}/api/first-win/${route}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(30_000),
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).catch(() => {
    throw new Stop(`${site} isn't answering.`);
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Stop(data.error ?? `The site answered ${response.status}.`);
  return data;
}

export function run(main: () => Promise<void>): void {
  main().catch((error: unknown) => {
    console.error(error instanceof Stop ? error.message : "Something went wrong. Try again.");
    if (!(error instanceof Stop)) console.error(error instanceof Error ? error.name : "");
    process.exit(1);
  });
}
