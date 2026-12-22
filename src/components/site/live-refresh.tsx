"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const FAST = 2000;
const SLOW = 15_000;

/**
 * Keeps an open page up to date. It asks a tiny cached endpoint whether
 * anything changed and only then renders the page again on the server.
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
    let failures = 0;
    let stopped = false;

    async function check() {
      clearTimeout(timer);
      try {
        const response = await fetch("/api/live", {
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw new Error(String(response.status));
        const { revision: latest } = await response.json();
        failures = 0;
        setOffline(false);
        if (latest !== shown.current) {
          shown.current = latest;
          router.refresh();
        }
      } catch {
        failures++;
        if (failures > 2) setOffline(true);
      }
      if (stopped) return;
      const pause = document.hidden ? SLOW : FAST;
      // Spread out, so that all viewers do not ask at the same moment.
      const wait = Math.min(pause * 2 ** Math.min(failures, 3), SLOW);
      timer = setTimeout(check, wait * (0.85 + Math.random() * 0.3));
    }

    const wake = () => {
      if (!document.hidden) void check();
    };
    timer = setTimeout(check, FAST);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [router]);

  return (
    <div role="status" className="contents">
      {offline && (
        <p className="fixed inset-x-4 bottom-4 z-50 mx-auto w-fit rounded-md border border-input bg-popover px-4 py-3 text-sm">
          Connection lost. Scores may be out of date until it is back.
        </p>
      )}
    </div>
  );
}
