/**
 * Runs a real MongoDB replica set on this machine without installing MongoDB.
 * Data lives in .data/mongo and survives restarts. Use Atlas in production.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";

const port = Number(process.env.DEV_DB_PORT ?? 27027);
const dbPath = path.resolve(process.env.DEV_DB_PATH ?? ".data/mongo");
mkdirSync(dbPath, { recursive: true });

const replSet = await MongoMemoryReplSet.create({
  replSet: { name: "kite", count: 1, storageEngine: "wiredTiger" },
  instanceOpts: [
    {
      port,
      dbPath,
      launchTimeout: 60_000,
      args: ["--wiredTigerCacheSizeGB", "0.25"],
    },
  ],
});

console.log(`MongoDB replica set ready on port ${port}. Data: ${dbPath}`);
console.log(
  `MONGODB_URI=mongodb://127.0.0.1:${port}/kite-championship?replicaSet=kite`,
);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  await replSet.stop({ doCleanup: false });
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
