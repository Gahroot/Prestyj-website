/**
 * Log lines never carry prospect text, file names, file contents, links, passcodes or keys.
 * Only fixed wording, build handles (a hash), codes and numbers go through here.
 */
export type Log = (message: string) => void;

export const log: Log = (message) => {
  console.log(`${new Date().toISOString()} ${message}`);
};

/** A problem that ends a build. `reason` is written for a person and holds no prospect text. */
export class BuildFailure extends Error {
  constructor(
    readonly code: string,
    readonly reason: string,
  ) {
    super(code);
    this.name = "BuildFailure";
  }
}

/** Our own errors, whose message is fixed wording and safe to log. */
export class RunnerError extends Error {
  override name = "RunnerError";
}

/** Error text that is safe to log: unknown messages could quote prospect text, so only their type. */
export function safeError(error: unknown): string {
  if (error instanceof BuildFailure || error instanceof RunnerError) return error.message;
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code;
    return `${error.name}${code ? ` ${code}` : ""}`;
  }
  return "unknown error";
}
