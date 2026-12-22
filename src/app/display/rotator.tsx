"use client";

import { ChevronLeft, ChevronRight, Maximize, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { formatClock } from "@/lib/time";
import { cn } from "@/lib/utils";

export interface Scene {
  key: string;
  title: string;
  content: ReactNode;
}

function Clock({ timezone }: { timezone: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  return (
    <time className="score text-3xl">{now && formatClock(now, timezone)}</time>
  );
}

/** Shows one scene after another and jumps to a new winner at once. */
export function Rotator({
  scenes,
  seconds,
  timezone,
  message,
  brand,
}: {
  scenes: Scene[];
  seconds: number;
  timezone: string;
  message: string;
  brand: ReactNode;
}) {
  const [current, setCurrent] = useState(scenes[0]?.key);
  const [paused, setPaused] = useState(false);
  const index = Math.max(
    0,
    scenes.findIndex((scene) => scene.key === current),
  );
  const scene = scenes[index];
  const keys = scenes.map((item) => item.key).join("|");

  const go = (step: number) =>
    setCurrent(scenes[(index + step + scenes.length) % scenes.length]?.key);

  const known = useRef(keys);
  useEffect(() => {
    const before = known.current.split("|");
    known.current = keys;
    const winner = keys
      .split("|")
      .find((key) => key.startsWith("winner:") && !before.includes(key));
    // Next tick: the new scene is in the list by then.
    if (winner) {
      const timer = setTimeout(() => setCurrent(winner), 0);
      return () => clearTimeout(timer);
    }
  }, [keys]);

  const next = scenes[(index + 1) % Math.max(scenes.length, 1)]?.key;
  useEffect(() => {
    if (paused || scenes.length < 2) return;
    // A winner stays on screen for longer.
    const stay = scene?.key.startsWith("winner:") ? seconds * 1.5 : seconds;
    const timer = setTimeout(() => setCurrent(next), stay * 1000);
    return () => clearTimeout(timer);
  }, [scene?.key, next, paused, seconds, scenes.length]);

  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const keepAwake = () => {
      if (document.visibilityState === "visible")
        navigator.wakeLock
          ?.request("screen")
          .then((sentinel) => (lock = sentinel))
          .catch(() => {});
    };
    keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release();
    };
  }, []);

  if (!scene) return null;
  const control = cn(buttonVariants({ variant: "ghost", size: "icon" }));
  return (
    <div
      data-tv
      className="group flex h-dvh flex-col overflow-hidden"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(1);
        if (event.key === "ArrowLeft") go(-1);
      }}
    >
      <header className="flex items-center gap-6 border-b border-border px-[3vw] py-[1.6vh]">
        {brand}
        <h1 className="flex-1 truncate text-center text-2xl">{scene.title}</h1>
        <Clock timezone={timezone} />
      </header>
      <section
        key={scene.key}
        aria-label={scene.title}
        className="flex min-h-0 flex-1 animate-in flex-col justify-center px-[3vw] py-[2.5vh] duration-500 fade-in"
      >
        {scene.content}
      </section>
      <footer className="flex h-[7vh] items-center gap-4 border-t border-border px-[3vw]">
        <p className="flex-1 truncate text-lg">{message}</p>
        <div className="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            className={control}
            onClick={() => go(-1)}
            aria-label="Previous scene"
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            className={control}
            onClick={() => setPaused(!paused)}
            aria-label={paused ? "Continue" : "Pause"}
          >
            {paused ? <Play /> : <Pause />}
          </button>
          <button
            type="button"
            className={control}
            onClick={() => go(1)}
            aria-label="Next scene"
          >
            <ChevronRight />
          </button>
          <button
            type="button"
            className={control}
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen()
            }
            aria-label="Full screen"
          >
            <Maximize />
          </button>
        </div>
        <ol className="flex gap-1.5" aria-hidden>
          {scenes.map((item) => (
            <li
              key={item.key}
              className={cn(
                "size-2.5 rotate-45 rounded-[2px]",
                item === scene ? "bg-primary" : "bg-input/60",
              )}
            />
          ))}
        </ol>
      </footer>
    </div>
  );
}
