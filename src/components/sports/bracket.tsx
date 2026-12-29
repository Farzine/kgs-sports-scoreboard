import { Trophy } from "lucide-react";
import Link from "next/link";
import { LiveBadge } from "@/components/ui/badge";
import { isDouble, placed } from "@/lib/progress";
import { formatClock } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { CompetitionView, MatchView } from "@/server/views";
import { knockoutRoundName } from "@/tournament/labels";
import { bracketPart, type BracketPart } from "@/tournament/types";
import { Score, Won } from "./match-card";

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
        match.status === "live" && "border-live ring-1 ring-live",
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
              "flex items-center gap-1 px-2",
              large ? "h-12 text-base" : "h-9 text-sm",
              index === 0 && "border-b border-border",
              (lost || !player.known) && "text-muted-foreground",
              won && "bg-primary/15 font-bold",
              !player.known && "text-xs italic",
            )}
          >
            <span className="line-clamp-2 min-w-0 flex-1 leading-none">
              {player.name}
            </span>
            {won && <Won className="size-4" />}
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

/** The place everyone in the bracket plays for. */
function Champion({ names }: { names: string[] }) {
  const known = names.length > 0;
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 rounded-lg border-2 px-3 py-4 text-center",
        known ? "border-gold bg-gold/15" : "border-dashed border-input",
      )}
    >
      <Trophy
        className={cn("size-9", known ? "text-gold" : "text-muted-foreground")}
        aria-hidden
      />
      <span>
        <span className="block text-sm text-muted-foreground">Champion</span>
        <span
          className={cn(
            "block text-lg leading-tight font-bold text-balance",
            known && "text-champion",
          )}
        >
          {known ? names.join(", ") : "Winner of the final"}
        </span>
      </span>
    </div>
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
function WideBracket({
  rounds,
  final,
  finalName = "Final",
  extra: third,
  champion,
  timezone,
}: Layout) {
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
          <h3 className="mb-2 text-center text-sm font-semibold text-sport">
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
      <div className={cn("flex gap-6", champion && "min-h-144")}>
        {half("left")}
        <div className="relative flex w-0 min-w-52 flex-[1.35] flex-col">
          <h3 className="mb-2 text-center text-base">{finalName}</h3>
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
            {champion && (
              <div className="absolute inset-x-0 top-2">
                <Champion names={champion} />
              </div>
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
function SwipeBracket({ rounds, final, extra, champion, timezone }: Layout) {
  const columns = [
    ...rounds,
    { name: "Final", matches: extra ? [final, extra] : [final] },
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
            {matches.includes(final) && champion && (
              <div className="mb-5">
                <Champion names={champion} />
              </div>
            )}
            <ol className="space-y-8 pb-8">
              {matches.map((match) => (
                <li key={match.id}>
                  {match === extra && (
                    <h4 className="mb-2 text-sm font-medium text-muted-foreground">
                      {extraName(match)}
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

const extraName = (match: MatchView) =>
  match.thirdPlace ? "Third place" : "Match 2";

const TWICE = "The player from the lower bracket has to win the final twice.";

/** The lower bracket, a column for each round, and the final beside it. */
function LowerBracket({ rounds, final, extra, champion, timezone }: Layout) {
  return (
    <div data-scroller className="overflow-x-auto pb-3">
      <div className="flex gap-6">
        {rounds.map(({ name, matches }) => (
          <div key={name} className="flex w-0 min-w-38 flex-1 flex-col">
            <h3 className="mb-2 text-center text-sm font-semibold text-sport">
              {name}
            </h3>
            <ol className="flex flex-1 flex-col justify-around">
              {matches.map((match) => (
                <li key={match.id} className="py-3.5">
                  <BracketMatch match={match} timezone={timezone} />
                </li>
              ))}
            </ol>
          </div>
        ))}
        <div className="flex w-0 min-w-52 flex-[1.35] flex-col gap-6">
          <Champion names={champion!} />
          <div>
            <h3 className="mb-2 text-center text-base">Final</h3>
            <BracketMatch match={final} timezone={timezone} large />
          </div>
          {extra ? (
            <div className="mt-2 pb-5">
              <h3 className="mb-2 text-center text-base">{extraName(extra)}</h3>
              <BracketMatch match={extra} timezone={timezone} large />
            </div>
          ) : (
            <p className="mt-2 text-center text-sm text-balance text-muted-foreground">
              {TWICE}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function DoubleBracket({
  matches,
  champion,
  timezone,
  only,
}: {
  matches: MatchView[];
  champion: string[];
  timezone: string;
  only?: "upper" | "lower";
}) {
  const columns = (part: BracketPart) =>
    [
      ...Map.groupBy(
        matches
          .filter((match) => bracketPart(match)?.part === part)
          .sort((x, y) => x.round - y.round || x.position - y.position),
        (match) => match.label,
      ),
    ].map(([name, list]) => ({ name, matches: list }));
  const upper = columns("upper");
  const lower = columns("lower");
  const [final, extra] = columns("final").flatMap((column) => column.matches);
  const last = upper.at(-1)!;
  const layout = { final: final!, extra, champion, timezone };
  return (
    <>
      <div className="hidden space-y-10 lg:block">
        {only !== "lower" && (
          <section aria-label="Upper bracket">
            {!only && <h2 className="mb-4 text-xl">Upper bracket</h2>}
            <WideBracket
              rounds={upper.slice(0, -1).map((column) => ({
                ...column,
                name: column.name
                  .replace("Upper ", "")
                  .replace(/^./, (first) => first.toUpperCase()),
              }))}
              final={last.matches[0]!}
              finalName={last.name}
              timezone={timezone}
            />
          </section>
        )}
        {only !== "upper" && (
          <section aria-label="Lower bracket and final">
            {!only && <h2 className="mb-4 text-xl">Lower bracket and final</h2>}
            <LowerBracket {...layout} rounds={lower} />
          </section>
        )}
      </div>
      <div className="lg:hidden">
        <SwipeBracket {...layout} rounds={[...upper, ...lower]} />
        {!extra && (
          <p className="mt-2 text-sm text-muted-foreground">{TWICE}</p>
        )}
      </div>
    </>
  );
}

interface Layout {
  rounds: { name: string; matches: MatchView[] }[];
  final: MatchView;
  finalName?: string;
  /** The match for third place, or the second match of a final. */
  extra?: MatchView;
  /** Left out where the last match does not decide the competition. */
  champion?: string[];
  timezone: string;
}

export function Bracket({
  competition,
  timezone,
  only,
}: {
  competition: CompetitionView;
  timezone: string;
  /** One half of a double elimination, for screens that cannot scroll. */
  only?: "upper" | "lower";
}) {
  const knockout = competition.matches.filter(
    (match) => match.stage === "knockout",
  );
  if (isDouble(knockout))
    return (
      <div data-sport={competition.sport}>
        <DoubleBracket
          matches={knockout}
          champion={placed(competition, 1)}
          timezone={timezone}
          only={only}
        />
      </div>
    );
  const last = competition.knockoutRounds;
  const final = knockout.find(
    (match) => match.round === last && !match.thirdPlace,
  );
  if (!final) return null;
  const layout: Layout = {
    final,
    champion: placed(competition, 1),
    extra: knockout.find((match) => match.thirdPlace),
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
