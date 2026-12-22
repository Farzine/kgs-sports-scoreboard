"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** Tabs that are links, so every view has its own address. */
export function LinkTabs({
  label,
  tabs,
  current,
  className,
}: {
  label: string;
  tabs: { key: string; name: string; href: string }[];
  current: string;
  className?: string;
}) {
  const active = useRef<HTMLAnchorElement>(null);
  // On a phone the chosen tab can be outside the row.
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [current]);
  return (
    <nav aria-label={label} className={cn("border-b border-border", className)}>
      <ul className="-mb-px flex [scrollbar-width:none] overflow-x-auto">
        {tabs.map(({ key, name, href }) => (
          <li key={key}>
            <Link
              ref={key === current ? active : undefined}
              href={href}
              scroll={false}
              aria-current={key === current ? "page" : undefined}
              className="flex h-12 items-center border-b-2 border-transparent px-4 font-semibold whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current]:border-primary aria-[current]:text-foreground"
            >
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
