import path from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests:   npx vitest run --config scripts/first-win-runner/vitest.config.ts
// Safety tests: FIRST_WIN_DOCKER_TESTS=1 npx vitest run --config scripts/first-win-runner/vitest.config.ts
export default defineConfig({
  cacheDir: path.join(__dirname, "../../node_modules/.vite/first-win-runner"),
  test: {
    root: __dirname,
    environment: "node",
    include: ["tests/**/*.test.ts"],
    exclude: process.env.FIRST_WIN_DOCKER_TESTS === "1" ? [] : ["tests/safety.test.ts"],
    fileParallelism: false,
  },
});
