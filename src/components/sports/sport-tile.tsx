import { Emblem } from "@/components/brand/emblem";
import { LiveBadge } from "@/components/ui/badge";
import { QuickLink } from "@/components/ui/quick-link";
import { cn } from "@/lib/utils";
import type { Sport } from "@/sports";

/** One sport in its own colours, with its object looking over the edge. */
export function SportTile({
  sport,
  name,
  live = 0,
  note,
  className,
  onClick,
}: {
  sport: Sport;
  name: string;
  live?: number;
  note?: string;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <QuickLink
      href={`/sports/${sport}`}
      onClick={onClick}
      data-sport={sport}
      className={cn(
        "group striped relative isolate flex h-40 w-full flex-col justify-end overflow-hidden rounded-lg border border-border bg-card p-4 transition-[translate,border-color] duration-300 hover:-translate-y-1 hover:border-sport",
        className,
      )}
    >
      <span
        aria-hidden
        className="absolute inset-0 -z-10 opacity-55 transition-[opacity,scale] duration-500 patterned group-hover:scale-110 group-hover:opacity-100"
      />
      <Emblem
        sport={sport}
        large
        className="absolute top-6 -right-4 -z-10 size-24 transition-transform duration-300 ease-out group-hover:-translate-x-2 group-hover:-translate-y-1 group-hover:scale-115 group-hover:-rotate-8 md:top-4 md:size-20 lg:top-3 lg:-right-3 lg:size-28 xl:size-32"
      />
      {live > 0 && (
        <LiveBadge className="absolute top-4 left-4 text-xs">
          {live} live
        </LiveBadge>
      )}
      <span className="max-w-[7em] sporty text-xl leading-[0.95] text-foreground [text-shadow:0_1px_8px_var(--card)]">
        {name}
      </span>
      {note && (
        <span className="mt-1 text-sm font-medium text-foreground/85 [text-shadow:0_1px_6px_var(--card)]">
          {note}
        </span>
      )}
    </QuickLink>
  );
}
