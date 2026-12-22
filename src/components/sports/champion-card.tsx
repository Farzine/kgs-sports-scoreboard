import { Trophy } from "lucide-react";
import { Emblem } from "@/components/brand/emblem";
import { LiveBadge } from "@/components/ui/badge";
import { QuickLink } from "@/components/ui/quick-link";
import { placed, steps } from "@/lib/progress";
import { liveMatches, sportPath } from "@/lib/select";
import type { CompetitionView } from "@/server/views";
import { sports } from "@/sports";
import { Place } from "./event-board";

/** One decided event: its champion large, second and third below. */
export function ChampionCard({
  competition,
}: {
  competition: CompetitionView;
}) {
  const { sport, name } = competition;
  return (
    <QuickLink
      href={sportPath(competition)}
      data-sport={sport}
      className="group striped relative isolate grid content-between gap-6 overflow-hidden rounded-lg border border-gold/50 p-5 pt-7 transition-[translate,border-color] duration-200 patterned hover:-translate-y-1 hover:border-gold sm:p-7 sm:pt-9"
    >
      <Emblem
        sport={sport}
        large
        className="absolute -right-4 -bottom-6 -z-10 size-40 transition-transform duration-500 ease-out group-hover:scale-110 group-hover:-rotate-6 sm:top-6 sm:right-6 sm:bottom-auto sm:size-52"
      />
      <span className="sm:pr-56">
        <span className="block sporty text-xl text-sport sm:text-2xl">
          {name}
        </span>
        <span className="mt-5 flex items-center gap-2.5 font-semibold text-gold">
          <span className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gold text-background">
            <Trophy className="size-4.5" aria-hidden />
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 w-1/2 animate-sheen bg-linear-to-r from-transparent via-white/80 to-transparent opacity-0"
            />
          </span>
          Champion
        </span>
        <span className="mt-2.5 block text-[clamp(1.75rem,1.2rem+2.2vw,3rem)] leading-[1.05] font-bold text-balance text-champion">
          {placed(competition, 1).join(", ")}
        </span>
      </span>
      <span className="grid gap-2 pr-32 sm:pr-56">
        {([2, 3] as const).map((place) => {
          const names = placed(competition, place);
          return (
            names.length > 0 && (
              <span key={place} className="flex items-center gap-2.5">
                <Place place={place} />
                <span className="min-w-0">{names.join(", ")}</span>
              </span>
            )
          );
        })}
      </span>
    </QuickLink>
  );
}

/** An event that has no champion yet, and how far it is. */
export function OpenEvent({ competition }: { competition: CompetitionView }) {
  const { sport, name, matches } = competition;
  const now = steps(competition).find((step) => step.state === "now");
  return (
    <QuickLink
      href={sportPath(competition)}
      data-sport={sport}
      className="group striped relative flex items-center gap-4 overflow-hidden rounded-lg border border-border bg-card p-4 pt-5 transition-colors hover:border-sport"
    >
      <Emblem
        sport={sport}
        className="size-12 transition-transform duration-300 group-hover:scale-115 group-hover:-rotate-6"
      />
      <span className="min-w-0 flex-1">
        <span className="block sporty text-lg leading-tight">{name}</span>
        <span className="text-sm text-muted-foreground">
          {matches.length ? now?.name : `${sports[sport].name}, not started`}
        </span>
      </span>
      {liveMatches(matches).length > 0 && <LiveBadge className="text-xs" />}
    </QuickLink>
  );
}
