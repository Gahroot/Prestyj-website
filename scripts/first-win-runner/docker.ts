import { spawn } from "node:child_process";
import { RunnerError } from "./log";

export interface DockerResult {
  code: number;
  stdout: Buffer;
  stderr: string;
}
export interface DockerOptions {
  input?: Buffer;
  env?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
}

/** Runs the docker command line tool. Never through a shell, so nothing in args is interpreted. */
export function docker(args: string[], options: DockerOptions = {}): Promise<DockerResult> {
  const { input, env, timeoutMs = 120_000, maxBytes = 64 * 1024 * 1024 } = options;
  return new Promise((resolve, reject) => {
    // Docker gets no secrets in its environment unless a call passes one on purpose.
    const { PATH, HOME, DOCKER_HOST, DOCKER_CONFIG, DOCKER_CONTEXT, XDG_RUNTIME_DIR } = process.env;
    const base = { PATH, HOME, DOCKER_HOST, DOCKER_CONFIG, DOCKER_CONTEXT, XDG_RUNTIME_DIR };
    const child = spawn("docker", args, {
      stdio: [input ? "pipe" : "ignore", "pipe", "pipe"],
      env: { ...base, ...env } as unknown as NodeJS.ProcessEnv,
    });
    const chunks: Buffer[] = [];
    let size = 0;
    let stderr = "";
    let problem = "";
    const stop = (why: string) => {
      problem = why;
      child.kill("SIGKILL");
    };
    const timer = setTimeout(() => stop("took too long"), timeoutMs);
    child.stdout!.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) stop("sent back too much");
      else chunks.push(chunk);
    });
    child.stderr!.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-4000);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (problem) reject(new RunnerError(`docker ${args[0]} ${problem}`));
      else resolve({ code: code ?? 1, stdout: Buffer.concat(chunks), stderr });
    });
    if (input) {
      child.stdin!.on("error", () => undefined);
      child.stdin!.end(input);
    }
  });
}

/** Like docker(), but a non-zero exit is an error. The error names the step only. */
export async function dockerOk(args: string[], options: DockerOptions = {}): Promise<string> {
  const result = await docker(args, options);
  if (result.code !== 0) throw new RunnerError(`docker ${args[0]} failed (code ${result.code})`);
  return result.stdout.toString("utf8").trim();
}
