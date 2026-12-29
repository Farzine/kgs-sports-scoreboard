/**
 * The site as the browser tests see it: the production build on port 3210 with
 * its own database in memory, demo data and three accounts. It sets
 * MONGODB_URI and the key for OpenRouter itself, so the database and the
 * account from .env.local are never used.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout } from "node:timers/promises";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import type { Role } from "@/lib/constants";

if (!existsSync(".next/BUILD_ID"))
  throw new Error("Run npm run build first. The tests use the real build.");
const password = process.env.E2E_PASSWORD;
if (!password) throw new Error("E2E_PASSWORD is not set.");

const dbPath = mkdtempSync(path.join(tmpdir(), "kite-e2e-"));
const database = await MongoMemoryReplSet.create({
  replSet: { name: "e2e", count: 1, storageEngine: "wiredTiger" },
  instanceOpts: [
    {
      dbPath,
      launchTimeout: 60_000,
      args: ["--wiredTigerCacheSizeGB", "0.25"],
    },
  ],
});
process.env.MONGODB_URI = database.getUri("kite-e2e");

const { createUser } = await import("@/server/users");
const { Competitions, Events } = await import("@/server/models");
const { connect } = await import("@/server/db");
await connect();
await import("../../scripts/seed-demo");
// The seed closes its connection when it is done.
const { default: mongoose } = await import("mongoose");
await mongoose.connect(process.env.MONGODB_URI);

const event = await Events.findOne({ slug: "demo" }).lean();
const darts = await Competitions.findOne({ slug: "darts-knockdown" }).lean();
const account = (name: string, role: Role, competitionIds: string[] = []) =>
  createUser(null, {
    name,
    email: `${role.replace("_", "-")}@example.com`,
    password,
    role,
    eventIds: role === "super_admin" ? [] : [String(event!._id)],
    competitionIds,
  });
await account("Test admin", "super_admin");
await account("Test organiser", "event_admin");
await account("Test scorekeeper", "scorekeeper", [String(darts!._id)]);
await account("Test viewer", "viewer");
await mongoose.disconnect();

const port = process.env.E2E_PORT ?? "3210";
const site = spawn(
  // Not node_modules/.bin/next: Windows cannot start that file directly.
  process.execPath,
  [
    "--import",
    "./tests/e2e/fake-openrouter.mjs",
    "node_modules/next/dist/bin/next",
    "start",
    "--port",
    port,
    "--hostname",
    "localhost",
  ],
  {
    stdio: "inherit",
    env: { ...process.env, OPENROUTE_API_KEY: "not-a-real-key" },
  },
);
// Playwright stops the database together with this process. It needs a moment
// to close its files.
process.on("SIGTERM", () => site.kill());
process.on("SIGINT", () => site.kill());
site.on("exit", async () => {
  await setTimeout(2000);
  rmSync(dbPath, { recursive: true, force: true, maxRetries: 10 });
  process.exit(0);
});
