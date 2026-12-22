"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const FAST = 2000;
const SLOW = 15_000;
/** Pages do not all ask for the new score in the same instant. */
const SPREAD = 150;

/**
 * Keeps an open page up to date. The server says when something changed, and
 * only then is the page rendered again. If that connection is not possible, the
 * page asks a tiny cached endpoint every two seconds instead.
 */
export function LiveRefresh({ revision }: { revision: string }) {
  const router = useRouter();
  const shown = useRef(revision);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    shown.current = revision;
  }, [revision]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let source: EventSource | undefined;
    let failures = 0;
    let stopped = false;

    function see(latest: string) {
      failures = 0;
      setOffline(false);
      if (latest === shown.current) return;
      shown.current = latest;
      setTimeout(() => !stopped && router.refresh(), Math.random() * SPREAD);
    }

    function listen() {
      if (document.hidden) return;
      if (source && source.readyState !== EventSource.CLOSED) return;
      source = new EventSource("/api/live/stream");
      source.onmessage = (event) => see(event.data);
    }

    async function check() {
      clearTimeout(timer);
      try {
        const response = await fetch("/api/live", {
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw new Error(String(response.status));
        see((await response.json()).revision);
        listen();
      } catch {
        failures++;
        if (failures > 2) setOffline(true);
      }
      if (stopped) return;
      // With an open stream this only makes sure that nothing was missed.
      const open = source?.readyState === EventSource.OPEN;
      const pause = document.hidden || (open && !failures) ? SLOW : FAST;
      const wait = Math.min(pause * 2 ** Math.min(failures, 3), SLOW);
      // Spread out, so that all viewers do not ask at the same moment.
      timer = setTimeout(check, wait * (0.85 + Math.random() * 0.3));
    }

    // A browser allows few connections per site, so a page nobody looks at
    // gives its own back.
    const visibility = () => {
      if (document.hidden) source?.close();
      else void check();
    };
    listen();
    timer = setTimeout(check, FAST);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      stopped = true;
      clearTimeout(timer);
      source?.close();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, [router]);

  return (
    <div role="status" className="contents">
      {offline && (
        <p className="fixed inset-x-4 bottom-20 z-50 mx-auto w-fit rounded-md border border-input bg-popover px-4 py-3 text-sm lg:bottom-4">
          Connection lost. Scores may be out of date until it is back.
        </p>
      )}
    </div>
  );
}
