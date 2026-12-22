import type { MatchStatus } from "@/tournament/types";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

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
        "inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap text-live",
        className,
      )}
    >
      <span className="size-2 animate-live rounded-full bg-live" aria-hidden />
      {children}
    </span>
  );
}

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
