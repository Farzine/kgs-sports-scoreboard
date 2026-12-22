import { isFull, subscribe } from "@/server/live";
import { getRevision } from "@/server/public";

export const dynamic = "force-dynamic";
/** Seconds. The browser opens a new one by itself when this one ends. */
export const maxDuration = 300;

const END = 285_000;
const BEAT = 20_000;

/**
 * Tells an open page about a change at the moment it is saved. The page falls
 * back to asking /api/live when this is not available.
 */
export async function GET(request: Request) {
  if (isFull()) return new Response(null, { status: 503 });
  let revision: string;
  try {
    revision = await getRevision();
  } catch (error) {
    console.error(error);
    return new Response(null, { status: 503 });
  }

  const encoder = new TextEncoder();
  let leave = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      send(`retry: 1000\ndata: ${revision}\n\n`);
      const unsubscribe = subscribe((latest) => send(`data: ${latest}\n\n`));
      // Keeps proxies from closing a quiet connection.
      const beat = setInterval(() => send(": still here\n\n"), BEAT);
      const end = setTimeout(() => {
        leave();
        controller.close();
      }, END);
      leave = () => {
        unsubscribe();
        clearInterval(beat);
        clearTimeout(end);
      };
      request.signal.addEventListener("abort", leave);
    },
    cancel: () => leave(),
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // Not compressed and not collected on the way: every line counts.
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
