import { defineConfig, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";

// Made up for every run. Workers and the test server inherit it.
process.env.E2E_PASSWORD ??= randomUUID();
const baseURL = "http://localhost:3210";

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/output",
  // The tests share one event and one small computer.
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    actionTimeout: 10_000,
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /mobile\.spec/,
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
      testMatch: /mobile\.spec/,
    },
  ],
  webServer: {
    command: "tsx --conditions=react-server tests/e2e/server.ts",
    url: `${baseURL}/api/live`,
    timeout: 90_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
  },
});
