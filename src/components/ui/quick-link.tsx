"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * A link that fetches its page as soon as someone reaches for it, so that the
 * page is there when the click comes. Pages change with every score, so none
 * is fetched just because its link is on the screen.
 */
export function QuickLink(props: ComponentProps<typeof Link>) {
  const [near, setNear] = useState(false);
  const reach = () => setNear(true);
  return (
    <Link
      {...props}
      prefetch={near}
      onPointerEnter={reach}
      onPointerDown={reach}
      onFocus={reach}
    />
  );
}
