"use client";

import { Info as Icon } from "lucide-react";
import { Tooltip } from "radix-ui";
import { useState, type ReactNode } from "react";
import { buttonVariants } from "./button";

/** An i that explains something: on hover, on keyboard focus and on a tap. */
export function Info({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip.Provider delayDuration={150}>
      <Tooltip.Root open={open} onOpenChange={setOpen}>
        <Tooltip.Trigger
          type="button"
          aria-label={label}
          className={buttonVariants({ variant: "ghost", size: "icon" })}
          onClick={(event) => {
            // Radix closes on a click, and touch screens have nothing else.
            event.preventDefault();
            setOpen(true);
          }}
        >
          <Icon aria-hidden />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side="top"
            sideOffset={4}
            collisionPadding={12}
            className="z-60 max-w-[min(22rem,calc(100vw-1.5rem))] animate-in rounded-md border border-input bg-secondary p-4 text-sm leading-relaxed duration-150 fade-in"
          >
            {children}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
