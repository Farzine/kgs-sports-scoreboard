"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * Shows its content as large as the free space allows, so that a table with
 * three rows fills the screen and one with thirty is never cut off.
 * `grid-cols-1` keeps wide content from stretching the space it is measured in.
 */
export function Fit({
  children,
  max = 2.2,
}: {
  children: ReactNode;
  max?: number;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  // After every render, because new scores can change the size.
  useLayoutEffect(() => {
    const [space, content] = [outer.current!, inner.current!];
    const wide = content.querySelector("[data-scroller]") ?? content;
    const fit = () => {
      for (let zoom = max; zoom > 0.4; zoom -= 0.1) {
        content.style.zoom = String(zoom);
        if (
          content.offsetHeight * zoom <= space.clientHeight &&
          wide.scrollWidth <= wide.clientWidth
        )
          return;
      }
    };
    const resize = new ResizeObserver(fit);
    resize.observe(space);
    void document.fonts.ready.then(fit);
    return () => resize.disconnect();
  });

  return (
    <div
      ref={outer}
      className="grid min-h-0 flex-1 grid-cols-1 items-center overflow-hidden"
    >
      <div ref={inner}>{children}</div>
    </div>
  );
}
