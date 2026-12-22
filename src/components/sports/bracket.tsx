import Link from "next/link";
import { KiteMark } from "@/components/brand/emblem";
import { LiveBadge } from "@/components/ui/badge";
import { formatClock } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { CompetitionView, MatchView } from "@/server/views";
import { knockoutRoundName } from "@/tournament/labels";
import { Score } from "./match-card";

function BracketMatch({
  match,
  timezone,
  large = false,
}: {
  match: MatchView;
  timezone: string;
  large?: boolean;
}) {
  const note =
    match.result?.type === "bye"
      ? "Bye"
      : match.result?.type === "walkover"
        ? "Walkover"
        : match.sport === "fifa" && match.summary?.detail;
  return (
    <Link
      href={`/matches/${match.id}`}
      data-status={match.status}
      className={cn(
        "relative z-10 block w-full rounded-md border border-border bg-card transition-colors hover:border-input",
        match.status === "live" && "border-live/70",
        large && "border-primary/50 bg-popover",
      )}
    >
      {(["a", "b"] as const).map((side, index) => {
        const player = match.sides[index]!;
        const won = match.winner === side;
        const lost = match.winner !== null && !won;
        return (
          <span
            key={side}
            title={player.name}
            className={cn(
              "flex items-center gap-1.5 px-2.5",
              large ? "h-12 text-base" : "h-9 text-sm",
              index === 0 && "border-b border-border",
              (lost || !player.known) && "text-muted-foreground",
              won && "font-semibold",
              !player.known && "text-xs italic",
            )}
          >
            <span className="min-w-0 flex-1 truncate">{player.name}</span>
            {won && <KiteMark className="h-3 text-primary" />}
            {match.summary && match.result?.type !== "bye" && (
              <Score
                value={match.summary[side]}
                className={cn(
                  large ? "text-2xl" : "text-lg",
                  match.summary[side].length > 4 && "text-sm",
                )}
              />
            )}
          </span>
        );
      })}
      {(match.status === "live" ||
        note ||
        (match.scheduledAt && match.status === "scheduled")) && (
        <span className="absolute -bottom-5 left-0 flex w-full justify-between px-1 text-xs whitespace-nowrap text-muted-foreground">
          {match.status === "live" ? (
            <LiveBadge className="gap-1.5 text-xs" />
          ) : (
            note || formatClock(match.scheduledAt!, timezone)
          )}
        </span>
      )}
    </Link>
  );
}

/** Lines from a pair of matches to the match their winners meet in. */
function Cell({
  match,
  side,
  first,
  upper,
  last,
  timezone,
}: {
  match: MatchView;
  side: "left" | "right";
  first: boolean;
  upper: boolean;
  last: boolean;
  timezone: string;
}) {
  const left = side === "left";
  const done = match.winner !== null;
  const line = done ? "border-primary/70" : "border-input/60";
  return (
    <li className="relative flex flex-1 items-center py-3.5">
      {!first && (
        <span
          aria-hidden
          className={cn(
            "absolute top-1/2 w-3 border-t border-input/60",
            left ? "-left-3" : "-right-3",
          )}
        />
      )}
      <BracketMatch match={match} timezone={timezone} />
      <span
        aria-hidden
        className={cn(
          "absolute w-3 border-t",
          line,
          left ? "-right-3" : "-left-3",
          last
            ? "top-1/2"
            : upper
              ? "top-1/2 h-1/2"
              : "bottom-1/2 h-1/2 border-t-0 border-b",
          !last && (left ? "border-r" : "border-l"),
        )}
      />
    </li>
  );
}

/** A broadcast-style bracket: both halves run towards the final. */
function WideBracket({ rounds, final, third, timezone }: Layout) {
  const half = (side: "left" | "right") =>
    rounds.map(({ name, matches }, index) => {
      const middle = matches.length / 2;
      const mine =
        side === "left" ? matches.slice(0, middle) : matches.slice(middle);
      return (
        <div
          key={`${side}-${name}`}
          className="flex w-0 min-w-38 flex-1 flex-col"
        >
          <h3 className="mb-2 text-center text-sm font-medium text-muted-foreground">
            {name}
          </h3>
          <ol className="flex flex-1 flex-col">
            {mine.map((match, position) => (
              <Cell
                key={match.id}
                match={match}
                side={side}
                first={index === 0}
                upper={position % 2 === 0}
                last={index === rounds.length - 1}
                timezone={timezone}
              />
            ))}
          </ol>
        </div>
      );
    });

  return (
    <div data-scroller className="overflow-x-auto pb-3">
      <div className="flex min-h-112 gap-6">
        {half("left")}
        <div className="relative flex w-0 min-w-52 flex-[1.35] flex-col">
          <h3 className="mb-2 text-center text-base">Final</h3>
          <div className="relative flex flex-1 flex-col justify-center">
            {rounds.length > 0 && (
              <>
                <span
                  aria-hidden
                  className="absolute top-1/2 -left-3 w-3 border-t border-input/60"
                />
                <span
                  aria-hidden
                  className="absolute top-1/2 -right-3 w-3 border-t border-input/60"
                />
              </>
            )}
            <BracketMatch match={final} timezone={timezone} large />
            {third && (
              <div className="absolute inset-x-0 bottom-6 mx-auto max-w-56">
                <h3 className="mb-2 text-center text-sm font-medium text-muted-foreground">
                  Third place
                </h3>
                <BracketMatch match={third} timezone={timezone} />
              </div>
            )}
          </div>
        </div>
        {half("right").reverse()}
      </div>
    </div>
  );
}

/** On a phone each round is a column you swipe to, with the next one peeking. */
function SwipeBracket({ rounds, final, third, timezone }: Layout) {
  const columns = [
    ...rounds,
    { name: "Final", matches: third ? [final, third] : [final] },
  ];
  return (
    <div>
      <nav aria-label="Rounds" className="mb-4 flex gap-2 overflow-x-auto">
        {columns.map(({ name }, index) => (
          <a
            key={name}
            href={`#round-${index + 1}`}
            className="flex h-11 shrink-0 items-center rounded-md border border-input px-4 text-sm font-medium hover:bg-secondary"
          >
            {name}
          </a>
        ))}
      </nav>
      <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto scroll-smooth px-4">
        {columns.map(({ name, matches }, index) => (
          <section
            key={name}
            id={`round-${index + 1}`}
            className="w-[82%] shrink-0 snap-start scroll-mt-40 sm:w-[46%]"
          >
            <h3 className="mb-3 text-lg">{name}</h3>
            <ol className="space-y-8 pb-8">
              {matches.map((match) => (
                <li key={match.id}>
                  {match.thirdPlace && (
                    <h4 className="mb-2 text-sm font-medium text-muted-foreground">
                      Third place
                    </h4>
                  )}
                  <BracketMatch
                    match={match}
                    timezone={timezone}
                    large={match === final}
                  />
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

interface Layout {
  rounds: { name: string; matches: MatchView[] }[];
  final: MatchView;
  third: MatchView | undefined;
  timezone: string;
}

export function Bracket({
  competition,
  timezone,
}: {
  competition: CompetitionView;
  timezone: string;
}) {
  const knockout = competition.matches.filter(
    (match) => match.stage === "knockout",
  );
  const last = competition.knockoutRounds;
  const final = knockout.find(
    (match) => match.round === last && !match.thirdPlace,
  );
  if (!final) return null;
  const layout: Layout = {
    final,
    third: knockout.find((match) => match.thirdPlace),
    timezone,
    rounds: Array.from({ length: last - 1 }, (_, index) => ({
      name: knockoutRoundName(index + 1, last),
      matches: knockout
        .filter((match) => match.round === index + 1)
        .sort((x, y) => x.position - y.position),
    })),
  };
  return (
    <div data-sport={competition.sport}>
      <div className="hidden lg:block">
        <WideBracket {...layout} />
      </div>
      <div className="lg:hidden">
        <SwipeBracket {...layout} />
      </div>
    </div>
  );
}
