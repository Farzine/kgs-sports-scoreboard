"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** A long name can shrink to this share of the text around it. */
const SMALLEST = 0.7;

/**
 * Shows its content as large as the free space allows, so that a table with
 * three rows fills the screen and one with thirty is never cut off.
 * Everything with `data-fit` stays on one line.
 * On a phone the text keeps its size and the screen scrolls instead.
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
    const phone = matchMedia("(width < 40rem), (height < 31rem)");
    const fit = () => {
      // Names that only a screen reader gets are 1 px wide.
      const names = [
        ...content.querySelectorAll<HTMLElement>("[data-fit]"),
      ].filter((item) => item.clientWidth > 2);
      for (const name of names) name.style.fontSize = "";
      if (phone.matches) {
        content.style.zoom = "1";
        return;
      }
      const wide = [content, ...content.querySelectorAll("[data-scroller]")];
      // How much of a name fits on its line. All of it is 1.
      const room = (name: HTMLElement) => {
        const { paddingLeft, paddingRight } = getComputedStyle(name);
        const padding = parseFloat(paddingLeft) + parseFloat(paddingRight);
        return Math.min(
          1,
          (name.clientWidth - padding) / (name.scrollWidth - padding),
        );
      };
      for (let zoom = max; zoom > 0.4; zoom -= 0.05) {
        content.style.zoom = String(zoom);
        if (
          content.offsetHeight * zoom <= space.clientHeight &&
          wide.every((item) => item.scrollWidth <= item.clientWidth) &&
          // Rather everything a bit smaller than one name far too small.
          (zoom < 0.7 || names.every((name) => room(name) >= SMALLEST))
        )
          break;
      }
      const sizes = names.map(
        (name) => [name, room(name), getComputedStyle(name).fontSize] as const,
      );
      for (const [name, share, size] of sizes)
        if (share < 1)
          name.style.fontSize = `${parseFloat(size) * share * 0.985}px`;
    };
    const resize = new ResizeObserver(fit);
    resize.observe(space);
    void document.fonts.ready.then(fit);
    return () => resize.disconnect();
  });

  return (
    <div
      ref={outer}
      className="grid min-h-0 flex-1 grid-cols-1 items-center overflow-hidden phone:flex-none phone:overflow-visible"
    >
      <div ref={inner}>{children}</div>
    </div>
  );
}
