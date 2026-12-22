"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Sport } from "@/sports";
import { Emblem } from "./emblem";
import type { Build } from "./three/stage";

const SHOWS: Record<Sport | "kite", () => Promise<Build>> = {
  kite: () => import("./three/kite").then((file) => file.kiteShow),
  fifa: () => import("./three/football").then((file) => file.footballShow),
  chess: () => import("./three/knight").then((file) => file.knightShow),
  nfs: () => import("./three/car").then((file) => file.carShow),
  darts: () => import("./three/dartboard").then((file) => file.dartsShow),
  "table-tennis": () =>
    import("./three/table-tennis").then((file) => file.tableTennisShow),
};

/**
 * A 3D object that moves. `children` is the still picture: the first paint, and
 * all that small or motion-sensitive devices ever load.
 */
export function LiveObject({
  show,
  className,
  children,
}: {
  show: Sport | "kite";
  className?: string;
  children: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const wanted =
      matchMedia(
        "(min-width: 768px) and (prefers-reduced-motion: no-preference)",
      ).matches &&
      !(navigator as { connection?: { saveData?: boolean } }).connection
        ?.saveData;
    if (!wanted) return;
    let stop: (() => void) | undefined;
    let left = false;
    const timer = setTimeout(async () => {
      try {
        const [{ mountStage }, build] = await Promise.all([
          import("./three/stage"),
          SHOWS[show](),
        ]);
        if (left || !canvas.current) return;
        stop = mountStage(canvas.current, build);
        setReady(true);
      } catch {
        // No WebGL: the picture stays.
      }
    }, 300);
    return () => {
      left = true;
      clearTimeout(timer);
      stop?.();
    };
  }, [show]);

  return (
    <div className={cn("relative", className)} aria-hidden>
      <div
        className={cn(
          "absolute inset-0 transition-opacity duration-200",
          ready && "opacity-0",
        )}
      >
        {children}
      </div>
      <canvas
        ref={canvas}
        className={cn(
          // The picture leaves first, so that the two never mix.
          "absolute inset-0 size-full transition-opacity delay-200 duration-500",
          !ready && "opacity-0",
        )}
      />
    </div>
  );
}

/** The object of one sport, in motion where the device allows it. */
export const SportObject = ({
  sport,
  className,
}: {
  sport: Sport;
  className?: string;
}) => (
  // The key gives every sport a canvas of its own.
  <LiveObject key={sport} show={sport} className={className}>
    <Emblem sport={sport} large className="size-full" />
  </LiveObject>
);
