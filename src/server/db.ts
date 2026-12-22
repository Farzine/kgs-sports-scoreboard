import "server-only";
import mongoose, { type ClientSession } from "mongoose";

interface Connection {
  ready: Promise<{ transactions: boolean }> | null;
}
// Survives hot reload in development and is shared by requests in production.
const holder = globalThis as unknown as { __kiteDb?: Connection };
const connection = (holder.__kiteDb ??= { ready: null });

async function open() {
  const uri = process.env.MONGODB_URI;
  if (!uri)
    throw new Error("MONGODB_URI is not set. Copy .env.example to .env.local.");
  await mongoose.connect(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
  });
  // Unique indexes must exist before the first write relies on them.
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  return { transactions: Boolean(hello.setName || hello.msg === "isdbgrid") };
}

export async function connect() {
  connection.ready ??= open().catch((error) => {
    connection.ready = null;
    throw error;
  });
  return connection.ready;
}

/**
 * Runs `work` in a transaction. MongoDB may run it again after a conflict, so
 * it must not have effects outside the database. A standalone server has no
 * transactions; there the caller has to hold a lock instead.
 */
export async function inTransaction<T>(
  work: (session: ClientSession | undefined) => Promise<T>,
): Promise<T> {
  const { transactions } = await connect();
  if (!transactions) return work(undefined);
  return mongoose.connection.transaction((session) => work(session), {
    readConcern: "snapshot",
    writeConcern: { w: "majority" },
  }) as Promise<T>;
}
