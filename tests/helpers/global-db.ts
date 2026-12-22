import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    mongo: string;
  }
}

/** One replica set for the whole run. Every test file uses its own database. */
export default async function setup(project: TestProject) {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [
      { launchTimeout: 60_000, args: ["--wiredTigerCacheSizeGB", "0.25"] },
    ],
  });
  project.provide("mongo", replSet.getUri());
  return () => replSet.stop();
}
