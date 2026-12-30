import { Trophy } from "lucide-react";
import { placed } from "@/lib/progress";
import { cn } from "@/lib/utils";
import type { CompetitionView } from "@/server/views";

const MEDALS = {
  1: { label: "Champion", colour: "var(--gold)", height: "h-40" },
  2: { label: "Runner-up", colour: "var(--silver)", height: "h-28" },
  3: { label: "Third place", colour: "var(--bronze)", height: "h-20" },
} as const;

/** A podium block cut like the kite: two facets that meet in a point. */
function Block({ place, className }: { place: 1 | 2 | 3; className?: string }) {
  const { colour } = MEDALS[place];
  const tint = (amount: number) =>
    `color-mix(in oklab, ${colour} ${amount}%, var(--background))`;
  return (
    <div className={cn("relative w-full", className)} aria-hidden>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
      >
        <polygon points="0,12 50,0 50,100 0,100" fill={tint(46)} />
        <polygon points="100,12 50,0 50,100 100,100" fill={tint(28)} />
        <polygon points="0,12 50,0 100,12 50,24" fill={tint(88)} />
      </svg>
      <span
        className="absolute inset-x-0 bottom-3 text-center score text-5xl"
        style={{ color: colour }}
      >
        {place}
      </span>
    </div>
  );
}

export function Podium({ competition }: { competition: CompetitionView }) {
  const at = (place: number) => placed(competition, place);
  if (!at(1).length) return null;
  return (
    <ol
      className="mx-auto grid max-w-2xl grid-cols-3 items-end gap-2 sm:gap-4"
      aria-label={`Winners of ${competition.name}`}
    >
      {([2, 1, 3] as const).map((place) => {
        const people = at(place);
        return (
          <li
            key={place}
            // Read out in order, shown with the champion in the middle.
            className={cn("flex flex-col gap-3 text-center", {
              invisible: !people.length,
            })}
          >
            <div>
              {place === 1 && (
                <Trophy
                  className="mx-auto mb-2 size-10 text-gold sm:size-14"
                  aria-hidden
                />
              )}
              <p
                data-fit
                className={cn(
                  "leading-tight font-semibold text-balance",
                  place === 1
                    ? "text-lg text-champion sm:text-2xl"
                    : "text-base sm:text-lg",
                )}
              >
                {people.join(", ")}
              </p>
              <p className="text-sm text-muted-foreground">
                {MEDALS[place].label}
              </p>
            </div>
            <Block place={place} className={MEDALS[place].height} />
          </li>
        );
      })}
    </ol>
  );
}
