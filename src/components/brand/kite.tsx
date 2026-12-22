"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { KiteTone } from "./kite-scene";

const LIME = ["#cfe95a", "#a9cf14", "#86ab0f", "#5f8408", "#466306", "#739a0b"];
const GOLD = ["#ffeaa6", "#f0c04a", "#d99a1c", "#a87110", "#7d520a", "#c48714"];
const OUTLINE = [
  [8.08, 0],
  [0.16, 8.15],
  [4.98, 14.48],
  [8.08, 11.29],
  [11.18, 14.48],
  [16, 8.15],
];

/** The same kite as a drawing: the first paint, and all that small or
 *  motion-sensitive devices ever load. */
function FlatKite({ tone }: { tone: KiteTone }) {
  const tints = tone === "gold" ? GOLD : LIME;
  const ridge = "8.08,7.2";
  return (
    <svg viewBox="-3 -2 22 26" className="size-full">
      <g transform="rotate(9 8 9)">
        {OUTLINE.map((point, index) => (
          <polygon
            key={index}
            points={`${point} ${OUTLINE[(index + 1) % 6]} ${ridge}`}
            fill={tints[index]}
          />
        ))}
        <path d="M8.08 18.54 10.33 15.59 8.08 13.28Z" fill="#c9d3c2" />
        <path d="M8.08 18.54 5.83 15.59 8.08 13.28Z" fill="#fff" />
      </g>
      <path
        d="M6.5 18.4 C6 21 3.6 19.4 2.4 20.8 S-.6 23 -2 21.4"
        fill="none"
        stroke="#8fa783"
        strokeWidth=".09"
      />
      {[
        ["#6fe36b", 6, 19.7],
        ["#efe0bd", 4.2, 20.2],
        ["#ffa826", 2.4, 20.8],
        ["#b99eff", 0.6, 21.9],
        ["#5bcfff", -1.2, 21.9],
      ].map(([color, x, y]) => (
        <path
          key={color}
          transform={`translate(${x} ${y})`}
          d="M-.62 0 0 -.42 .62 0 0 .42Z"
          fill={color as string}
        />
      ))}
    </svg>
  );
}

/** The company's kite as cut glass. Three.js loads only when it is worth it. */
export function Kite({
  tone = "glass",
  className,
}: {
  tone?: KiteTone;
  className?: string;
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
        const { mountKite } = await import("./kite-scene");
        if (left || !canvas.current) return;
        stop = mountKite(canvas.current, tone);
        setReady(true);
      } catch {
        // No WebGL: the drawing stays.
      }
    }, 300);
    return () => {
      left = true;
      clearTimeout(timer);
      stop?.();
    };
  }, [tone]);

  return (
    <div className={cn("relative", className)} aria-hidden>
      <div
        className={cn(
          "absolute inset-0 transition-opacity duration-700",
          ready && "opacity-0",
        )}
      >
        <FlatKite tone={tone} />
      </div>
      <canvas
        ref={canvas}
        className={cn(
          "absolute inset-0 size-full transition-opacity duration-700",
          !ready && "opacity-0",
        )}
      />
    </div>
  );
}
