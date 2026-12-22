"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Sport } from "@/sports";
import { Emblem } from "./emblem";
import type { Order } from "./three/worker";

/**
 * Hands a new canvas to a worker that draws `show` on it, and tells the worker
 * what happens on the page. Returns a function that ends it all.
 */
function perform(
  show: Sport | "kite",
  holder: HTMLElement,
  ready: () => void,
): () => void {
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 size-full";
  holder.append(canvas);
  const worker = new Worker(new URL("./three/worker.ts", import.meta.url), {
    type: "module",
  });
  const tell = (order: Order, moved: Transferable[] = []) =>
    worker.postMessage(order, moved);
  // Without 3D there never is a "ready", so the picture stays.
  worker.onmessage = ready;
  const offscreen = canvas.transferControlToOffscreen();
  tell({ canvas: offscreen, show }, [offscreen]);

  const resize = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth && clientHeight)
      tell({
        call: "size",
        with: [clientWidth, clientHeight, devicePixelRatio],
      });
  });
  resize.observe(canvas);
  const seen = new IntersectionObserver((entries) =>
    tell({ call: "play", with: [entries.at(-1)!.isIntersecting] }),
  );
  seen.observe(canvas);
  const follow = (event: PointerEvent) =>
    tell({
      call: "aim",
      with: [
        event.clientX / innerWidth - 0.5,
        event.clientY / innerHeight - 0.5,
      ],
    });
  addEventListener("pointermove", follow, { passive: true });
  canvas.addEventListener("click", () => tell({ call: "poke", with: [] }));

  return () => {
    removeEventListener("pointermove", follow);
    seen.disconnect();
    resize.disconnect();
    worker.terminate();
    canvas.remove();
  };
}

/**
 * A 3D object that moves. `children` is the still picture: the first paint, and
 * all that small, old or motion-sensitive devices ever load.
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
  const holder = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const wanted =
      matchMedia(
        "(min-width: 768px) and (prefers-reduced-motion: no-preference)",
      ).matches &&
      "transferControlToOffscreen" in HTMLCanvasElement.prototype &&
      !(navigator as { connection?: { saveData?: boolean } }).connection
        ?.saveData;
    if (!wanted) return;
    let stop: (() => void) | undefined;
    const start = () => {
      stop = perform(show, holder.current!, () => setReady(true));
    };
    // Words, scores and buttons come first. Safari has no idle callback.
    const idle = "requestIdleCallback" in window;
    const timer = idle
      ? requestIdleCallback(start, { timeout: 1500 })
      : setTimeout(start, 300);
    return () => {
      if (idle) cancelIdleCallback(timer as number);
      else clearTimeout(timer);
      stop?.();
      setReady(false);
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
      <div
        ref={holder}
        className={cn(
          // The picture leaves first, so that the two never mix.
          "absolute inset-0 transition-opacity delay-200 duration-500",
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
