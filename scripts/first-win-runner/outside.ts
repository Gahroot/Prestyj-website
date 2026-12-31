import { Resolver } from "node:dns/promises";
import { request } from "node:https";

/**
 * Looks at a public address the way a stranger's computer would. It asks public name servers
 * directly: this computer's own lookup remembers "no such name" for a long time, so an address
 * that already works for everyone else can look dead here.
 */
export interface Outside {
  /** What our door says at this address, or null when it cannot be reached. */
  door(host: string): Promise<"locked" | "open" | null>;
  /** Whether this computer is on the internet at all. */
  online(): Promise<boolean>;
}

const NAME_SERVERS = ["1.1.1.1", "8.8.8.8"];

async function headersOf(host: string): Promise<Record<string, unknown> | null> {
  try {
    const resolver = new Resolver({ timeout: 4000, tries: 2 });
    resolver.setServers(NAME_SERVERS);
    const [address] = await resolver.resolve4(host);
    return await new Promise((resolve, reject) => {
      const req = request(
        { host: address, servername: host, path: "/", headers: { host }, timeout: 8000 },
        (res) => {
          res.resume();
          resolve(res.headers);
        },
      );
      req.on("timeout", () => req.destroy(new Error("timeout")));
      req.on("error", reject);
      req.end();
    });
  } catch {
    return null;
  }
}

export const outside: Outside = {
  async door(host) {
    const answer = (await headersOf(host))?.["x-door"];
    return answer === "locked" || answer === "open" ? answer : null;
  },
  online: async () => (await headersOf("www.cloudflare.com")) !== null,
};
