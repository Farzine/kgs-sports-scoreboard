import type { MatchStatus } from "@/tournament/types";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The live sign, like the one in the corner of a sports broadcast: a leaning
 * plate, a dot that sends out rings, and light that runs over it. It grows with
 * the size of its text.
 */
export function LiveBadge({
  children = "Live",
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative isolate inline-flex h-[1.8em] shrink-0 items-center gap-[0.55em] px-[0.75em] sporty text-sm leading-none tracking-wide whitespace-nowrap text-live-foreground",
        className,
      )}
    >
      <span
        aria-hidden
        className="absolute inset-0 -z-10 -skew-x-[10deg] overflow-hidden rounded-[3px] bg-live"
      >
        <span className="absolute inset-y-0 left-0 w-1/3 animate-sheen bg-linear-to-r from-transparent via-white/55 to-transparent opacity-0" />
      </span>
      <span aria-hidden className="relative size-[0.5em]">
        <span className="absolute inset-0 animate-ping rounded-full bg-current" />
        <span className="absolute inset-0 rounded-full bg-current" />
      </span>
      {children}
    </span>
  );
}

/** A light that runs along the top edge of something in play. */
export const LiveEdge = () => (
  <span
    aria-hidden
    className="absolute inset-x-0 top-0 z-1 h-[5px] overflow-hidden"
  >
    <span className="block h-full w-1/4 animate-scan bg-linear-to-r from-transparent via-white to-transparent opacity-0" />
  </span>
);

const TONES = {
  neutral: "border-input text-muted-foreground",
  good: "border-primary/60 text-primary",
  warn: "border-gold/60 text-gold",
  bad: "border-destructive/60 text-destructive",
};

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

export const STATUS_LABELS: Record<MatchStatus, string> = {
  scheduled: "Scheduled",
  live: "Live",
  completed: "Finished",
};
