"use client";

import { ChevronLeft, ChevronRight, Maximize, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Emblem } from "@/components/brand/emblem";
import type { NavSport } from "@/components/site/header";
import { buttonVariants } from "@/components/ui/button";
import { formatClock } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { Sport } from "@/sports";

export interface Scene {
  key: string;
  /** Null on the one screen that adds all sports up. */
  sport: Sport | null;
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
  sports,
  only,
  seconds,
  timezone,
  message,
  brand,
}: {
  scenes: Scene[];
  sports: NavSport[];
  /** The sport this screen is kept on. */
  only: Sport | undefined;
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
  const name = sports.find((item) => item.sport === scene.sport)?.name;
  const control = cn(buttonVariants({ variant: "ghost", size: "icon" }));
  return (
    <div
      data-tv
      data-page-sport={scene.sport ?? undefined}
      className="group flex h-dvh flex-col overflow-hidden"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(1);
        if (event.key === "ArrowLeft") go(-1);
      }}
    >
      <header className="flex items-center gap-6 border-b-4 border-primary bg-secondary px-[3vw] py-[1.4vh]">
        {scene.sport && <Emblem sport={scene.sport} className="size-20" />}
        <h1 className="flex min-w-0 flex-1 items-baseline gap-5">
          <span className="text-5xl font-bold whitespace-nowrap text-primary">
            {name ?? "All sports"}
          </span>
          <span className="truncate text-3xl font-semibold">{scene.title}</span>
        </h1>
        {brand}
        <Clock timezone={timezone} />
      </header>
      <section
        key={scene.key}
        aria-label={`${name ?? "All sports"}: ${scene.title}`}
        className="flex min-h-0 flex-1 animate-in flex-col justify-center px-[3vw] py-[2.5vh] duration-500 fade-in"
      >
        {scene.content}
      </section>
      <footer className="flex h-[7vh] items-center gap-4 border-t border-border bg-secondary px-[3vw]">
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
        {/* Which sport is on. A click keeps the screen on that sport. */}
        <nav aria-label="Keep this screen on">
          <ul className="flex items-center gap-1">
            {sports
              .filter((item) => !only || item.sport === only)
              .map((item) => (
                <li key={item.sport} data-sport={item.sport}>
                  <Link
                    href={`/display?sport=${item.sport}`}
                    aria-current={
                      item.sport === scene.sport ? "true" : undefined
                    }
                    className="flex h-[5vh] items-center gap-2 rounded-full px-3 font-semibold text-muted-foreground aria-[current]:bg-background aria-[current]:text-sport aria-[current]:ring-2 aria-[current]:ring-sport"
                  >
                    <Emblem sport={item.sport} className="size-7" />
                    {item.name}
                  </Link>
                </li>
              ))}
            {only && (
              <li className="opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <Link
                  href="/display"
                  className="flex h-[5vh] items-center rounded-full px-3 font-semibold"
                >
                  Show all sports
                </Link>
              </li>
            )}
          </ul>
        </nav>
      </footer>
    </div>
  );
}
