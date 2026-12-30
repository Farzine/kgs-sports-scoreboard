import { Check } from "lucide-react";
import { Emblem } from "@/components/brand/emblem";
import { LiveBadge } from "@/components/ui/badge";
import { QuickLink } from "@/components/ui/quick-link";
import { formatClock } from "@/lib/time";
import { cn, plural } from "@/lib/utils";
import type { MatchView, SideView } from "@/server/views";
import type { Side } from "@/sports";

/** Stands beside whoever won. */
export const Won = ({ className }: { className?: string }) => (
  <span
    className={cn(
      "inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground",
      className,
    )}
  >
    <Check className="size-3.5" strokeWidth={3.5} aria-hidden />
    <span className="sr-only">Won</span>
  </span>
);

/** Which pieces someone plays. */
export function Pieces({ match, side }: { match: MatchView; side: Side }) {
  if (match.sport !== "chess" || match.score === null) return null;
  const white = (match.score as { white: Side }).white === side;
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
      <span
        aria-hidden
        className={cn(
          "size-3.5 rounded-full border border-input",
          white ? "bg-foreground" : "bg-black",
        )}
      />
      {white ? "White" : "Black"}
    </span>
  );
}

/** A score that flashes when it changes. */
export function Score({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  return (
    <span
      key={value}
      className={cn("inline-block animate-score score", className)}
    >
      {value}
    </span>
  );
}

export function MatchState({
  match,
  timezone,
}: {
  match: MatchView;
  timezone: string;
}) {
  if (match.status === "live") return <LiveBadge className="text-xs" />;
  if (match.status === "completed")
    return <span className="text-sm text-muted-foreground">Finished</span>;
  return (
    <span className="shrink-0 score text-base font-medium whitespace-nowrap text-muted-foreground">
      {match.scheduledAt ? formatClock(match.scheduledAt, timezone) : "Soon"}
    </span>
  );
}

function SideRow({ match, side }: { match: MatchView; side: Side }) {
  const index = side === "a" ? 0 : 1;
  const player: SideView = match.sides[index]!;
  const { summary, winner } = match;
  const lost = winner !== null && winner !== side;
  // A chess game has no score until it is over.
  const score = summary?.[side] === "–" ? undefined : summary?.[side];
  return (
    <div
      className={cn(
        "flex min-h-9 items-center gap-3",
        lost && "text-muted-foreground",
        !player.known && "text-muted-foreground italic",
      )}
    >
      <span
        data-fit
        className={cn(
          "line-clamp-2 min-w-0 flex-1 leading-tight tv:line-clamp-none tv:text-xl",
          winner === side && "font-semibold",
        )}
      >
        {player.name}
      </span>
      {winner === side && <Won />}
      {!score && <Pieces match={match} side={side} />}
      {summary?.current && match.status === "live" && (
        <Score
          value={summary.current[side]}
          className="min-w-7 text-right text-xl font-medium text-muted-foreground"
        />
      )}
      {score && (
        <Score
          value={score}
          className={cn(
            "min-w-7 text-right",
            score.length > 4 ? "text-lg" : "text-3xl",
          )}
        />
      )}
      {!summary && match.result?.type === "walkover" && winner === side && (
        <span className="text-sm text-muted-foreground">Walkover</span>
      )}
    </div>
  );
}

function FieldRows({ match }: { match: MatchView }) {
  const entered = match.field.filter((slot) => slot.entered).length;
  if (entered)
    return (
      <ol>
        {match.field.slice(0, Math.min(entered, 3)).map((slot) => (
          <li key={slot.entryId} className="flex min-h-8 items-center gap-3">
            <span className="w-4 score text-lg text-muted-foreground">
              {slot.rank}
            </span>
            <span data-fit className="min-w-0 flex-1 truncate tv:text-lg">
              {slot.name}
            </span>
            <Score value={slot.primary} className="text-xl" />
          </li>
        ))}
        <li className="mt-2 text-sm text-muted-foreground">
          {match.status === "completed"
            ? `${plural(match.field.length, "player")} in this ${match.group ? "group" : "round"}`
            : `${entered} of ${match.field.length} results in`}
        </li>
      </ol>
    );
  return (
    <p className="flex min-h-18 items-center text-muted-foreground">
      {plural(match.field.length, "player")}
    </p>
  );
}

/** One match in a list. The whole card opens the match. */
export function MatchCard({
  match,
  timezone,
  context = "competition",
  href = `/matches/${match.id}`,
}: {
  match: MatchView;
  timezone: string;
  /** Leave out what the page already says. */
  context?: "competition" | "round";
  href?: string;
}) {
  const detail = match.summary?.detail ?? match.note;
  return (
    <QuickLink
      href={href}
      data-sport={match.sport}
      data-status={match.status}
      className="group relative flex flex-col overflow-hidden rounded-lg border border-border bg-card p-4 transition-[translate,border-color] duration-200 hover:-translate-y-0.5 hover:border-sport"
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2.5 text-sm">
          {context === "competition" && (
            <Emblem
              sport={match.sport}
              className="size-7 transition-transform duration-200 group-hover:scale-120"
            />
          )}
          <span data-fit className="truncate">
            {context === "competition" && (
              <span className="font-medium">{match.competition} </span>
            )}
            <span className="text-muted-foreground">{match.label}</span>
          </span>
        </span>
        <MatchState match={match} timezone={timezone} />
      </div>
      {match.sides.length ? (
        <>
          <SideRow match={match} side="a" />
          <SideRow match={match} side="b" />
        </>
      ) : (
        <FieldRows match={match} />
      )}
      {(detail || match.venue || match.summary?.current) && (
        <p className="mt-2 flex justify-between gap-4 text-sm text-muted-foreground">
          <span>{match.summary?.current?.label ?? detail}</span>
          <span className="shrink-0">{match.venue}</span>
        </p>
      )}
    </QuickLink>
  );
}

export function MatchGrid({
  matches,
  short = false,
  href,
  ...props
}: {
  matches: MatchView[];
  /** Show no more than three on a phone. */
  short?: boolean;
  href?: (match: MatchView) => string;
  timezone: string;
  context?: "competition" | "round";
}) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {matches.map((match, index) => (
        <li
          key={match.id}
          className={cn("grid", short && index > 2 && "max-sm:hidden")}
        >
          <MatchCard match={match} href={href?.(match)} {...props} />
        </li>
      ))}
    </ul>
  );
}
