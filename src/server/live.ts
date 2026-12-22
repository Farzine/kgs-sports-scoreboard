import "server-only";
import type { mongo } from "mongoose";
import { Events, type EventDoc } from "./models";
import { getRevision, isShown, revisionOf, snapshotOf } from "./public";

type Listener = (revision: string) => void;

interface Hub {
  listeners: Set<Listener>;
  stop: (() => void) | null;
}
// Survives hot reload in development and is shared by requests in production.
const holder = globalThis as unknown as { __kiteLive?: Hub };
const hub = (holder.__kiteLive ??= { listeners: new Set(), stop: null });

/** More open pages than this on one server go back to asking. */
const MOST = 1500;

export const isFull = () => hub.listeners.size >= MOST;

/**
 * Calls `listener` the moment spectators could see something new. However many
 * listen, the server watches the database once. Returns how to leave.
 */
export function subscribe(listener: Listener) {
  hub.listeners.add(listener);
  hub.stop ??= watch();
  return () => {
    hub.listeners.delete(listener);
    if (hub.listeners.size) return;
    hub.stop?.();
    hub.stop = null;
  };
}

function watch() {
  let last = "";
  let stopped = false;
  let stream: mongo.ChangeStream<EventDoc> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;

  const tell = (revision: string) => {
    if (stopped || revision === last) return;
    last = revision;
    for (const listener of hub.listeners) listener(revision);
  };
  const ask = () => void getRevision().then(tell, () => {});

  const changed = (change: mongo.ChangeStreamDocument<EventDoc>) => {
    const event = "fullDocument" in change ? change.fullDocument : undefined;
    // Another event changed, or this one is no longer shown.
    if (!event || !isShown(event)) return ask();
    // Starts loading before the first page asks for it.
    snapshotOf(event).catch(() => {});
    tell(revisionOf(event));
  };

  // A MongoDB server without a replica set cannot report changes.
  const askInstead = () => {
    if (!stopped) timer ??= setInterval(ask, 1000);
  };

  void (async () => {
    try {
      // Also connects.
      last = await getRevision();
      if (stopped) return;
      stream = Events.collection.watch<EventDoc>([], {
        fullDocument: "updateLookup",
      }) as unknown as mongo.ChangeStream<EventDoc>;
      stream.on("change", changed);
      stream.on("error", askInstead);
      // Whatever happened before the watch began.
      ask();
    } catch {
      askInstead();
    }
  })();

  return () => {
    stopped = true;
    clearInterval(timer);
    stream?.close().catch(() => {});
  };
}
