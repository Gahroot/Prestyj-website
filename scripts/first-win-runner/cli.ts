#!/usr/bin/env npx tsx
/**
 * First Win runner
 *
 *   npx tsx scripts/first-win-runner/cli.ts setup     build the Docker images (first time, and after updates)
 *   npx tsx scripts/first-win-runner/cli.ts doctor    check that everything needed is in place
 *   npx tsx scripts/first-win-runner/cli.ts start     work until stopped with Ctrl+C
 *   npx tsx scripts/first-win-runner/cli.ts status    list the builds kept on this machine
 *   npx tsx scripts/first-win-runner/cli.ts cleanup <handle>   remove one build completely
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { SiteApi } from "./api";
import { loadConfig, loadEnvFile } from "./config";
import { docker, dockerOk } from "./docker";
import { doctor } from "./doctor";
import { log, RunnerError, safeError } from "./log";
import { Runner } from "./runner";
import { EZCODER_VERSION, IMAGES, Sandbox } from "./sandbox";
import { Store } from "./store";

async function setup(): Promise<void> {
  const folder = path.join(__dirname, "docker");
  for (const target of ["sidecar", "app", "builder", "checker"] as const) {
    console.log(`Building ${IMAGES[target]} (the builder takes several minutes the first time)`);
    const result = await docker(
      [
        "build",
        "--target",
        target,
        "--build-arg",
        `EZCODER_VERSION=${EZCODER_VERSION}`,
        "-t",
        IMAGES[target],
        folder,
      ],
      { timeoutMs: 60 * 60_000 },
    );
    if (result.code !== 0)
      throw new RunnerError(`Building ${IMAGES[target]} failed:\n${result.stderr}`);
  }
  console.log(`Downloading ${IMAGES.tunnel}`);
  await dockerOk(["pull", "-q", IMAGES.tunnel], { timeoutMs: 20 * 60_000 });
  console.log("Done. Next: doctor");
}

async function main(): Promise<void> {
  loadEnvFile();
  const [command, handle] = process.argv.slice(2);
  if (command === "setup") return setup();
  if (!["doctor", "start", "status", "cleanup"].includes(command ?? "")) {
    console.log("Use one of: setup, doctor, start, status, cleanup <handle>. See README.md.");
    process.exitCode = 1;
    return;
  }

  const config = loadConfig();
  mkdirSync(config.stateDir, { recursive: true, mode: 0o700 });
  const store = new Store(config.stateDir);

  if (command === "doctor") {
    const findings = await doctor(config);
    for (const f of findings)
      console.log(`${f.ok ? "OK  " : f.warning ? "NOTE" : "FIX "}  ${f.name}: ${f.detail}`);
    const bad = findings.filter((f) => !f.ok && !f.warning).length;
    console.log(
      bad ? `\n${bad} thing(s) to fix before starting.` : "\nEverything is in place. Next: start",
    );
    process.exitCode = bad ? 1 : 0;
  } else if (command === "status") {
    const builds = store.load();
    if (!builds.length) console.log("No builds on this machine.");
    for (const b of builds) {
      // The owner's own terminal: these links are not written to the log.
      const link =
        b.stage === "hosted"
          ? `  private: http://${config.bindAddress}:${b.port}  public address: ${b.warm ? "WARM" : "not warm yet"}${b.publicUrl ? `, open at ${b.publicUrl}` : ", locked"}`
          : "";
      console.log(
        b.change
          ? `${b.handle}  ${b.stage}  a change to ${b.change.demo}`
          : `${b.handle}  ${b.stage}  call: ${b.claim.callAt ?? "not set"}${link}`,
      );
    }
  } else if (command === "cleanup") {
    // With the lock held, so this never pulls a build out from under a working runner.
    const unlock = await store.lock();
    await new Sandbox(handle ?? "", config).destroy();
    store.remove(handle ?? "");
    unlock();
    console.log(`Removed ${handle}.`);
  } else {
    await store.lock();
    const runner = new Runner(
      config,
      new SiteApi(config.siteUrl, config.runnerToken, config.runnerId),
      store,
      (id) => new Sandbox(id, config),
      log,
    );
    let stopping = false;
    for (const signal of ["SIGINT", "SIGTERM"] as const) {
      process.on(signal, () => {
        if (stopping) process.exit(1);
        stopping = true;
        log("stopping; builds in progress carry on and are picked up at the next start");
        runner.stop();
      });
    }
    log(`started as ${config.runnerId}`);
    await runner.run();
    log("stopped");
    process.exit(0);
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof RunnerError ? error.message : `Stopped by a problem: ${safeError(error)}`,
  );
  process.exit(1);
});
