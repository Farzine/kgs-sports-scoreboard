import Link from "next/link";
import { Emblem, KiteMark } from "@/components/brand/emblem";
import { cn } from "@/lib/utils";
import type { MatchView } from "@/server/views";
import type { Side } from "@/sports";
import { MatchState, Score } from "./match-card";

function Player({ match, side }: { match: MatchView; side: Side }) {
  const player = match.sides[side === "a" ? 0 : 1]!;
  const won = match.winner === side;
  const lost = match.winner !== null && !won;
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-2 text-balance",
        side === "a" ? "items-end text-right" : "items-start text-left",
      )}
    >
      <span
        className={cn(
          "text-[clamp(1.125rem,0.75rem+1.9vw,2.75rem)] leading-[1.05] font-bold tracking-tight break-words hyphens-auto",
          lost && "text-muted-foreground",
          won && "text-champion",
          !player.known && "text-xl font-medium text-muted-foreground",
        )}
      >
        {player.name}
      </span>
      {won && (
        <span className="flex items-center gap-2 font-semibold text-primary">
          <KiteMark className="h-4" /> Winner
        </span>
      )}
      {match.sport === "chess" && match.score !== null && (
        <span className="flex items-center gap-2 text-muted-foreground">
          <span
            aria-hidden
            className={cn(
              "size-3.5 rounded-[3px] border border-input",
              (match.score as { white: Side }).white === side
                ? "bg-foreground"
                : "bg-background",
            )}
          />
          {(match.score as { white: Side }).white === side ? "White" : "Black"}
        </span>
      )}
    </div>
  );
}

/** One match as the main thing on the page. */
export function Scoreboard({
  match,
  timezone,
  linked = false,
}: {
  match: MatchView;
  timezone: string;
  linked?: boolean;
}) {
  // A chess game has no score to show until it is over.
  const summary = match.summary?.a === "–" ? null : match.summary;
  const long = summary && Math.max(summary.a.length, summary.b.length) > 4;
  const size = long
    ? "text-[clamp(1.4rem,0.6rem+3.4vw,3.75rem)]"
    : "text-[clamp(3.25rem,1.6rem+7vw,8.5rem)]";
  const title = (
    <>
      <span className="font-semibold">{match.competition}</span>{" "}
      <span className="text-muted-foreground">{match.label}</span>
    </>
  );
  return (
    <article
      data-sport={match.sport}
      data-status={match.status}
      className="relative overflow-hidden rounded-lg border border-border bg-card"
    >
      <header className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 sm:px-6">
        <span className="flex min-w-0 items-center gap-3">
          <Emblem sport={match.sport} className="size-8" />
          <span className="leading-snug">
            {linked ? (
              <Link
                href={`/matches/${match.id}`}
                className="after:absolute after:inset-0"
              >
                {title}
              </Link>
            ) : (
              title
            )}
          </span>
        </span>
        <MatchState match={match} timezone={timezone} />
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-4 py-8 sm:gap-8 sm:px-6 lg:py-12">
        <Player match={match} side="a" />
        <div className="text-center">
          {summary ? (
            <p
              className={cn(
                "flex items-center justify-center gap-[0.18em]",
                long && "flex-col sm:flex-row",
              )}
              aria-label={`${summary.a} to ${summary.b}`}
            >
              <Score value={summary.a} className={size} />
              <span
                aria-hidden
                className="h-[3px] w-4 shrink-0 rounded-full bg-input sm:w-6"
              />
              <Score value={summary.b} className={size} />
            </p>
          ) : (
            <p className="text-2xl font-semibold text-muted-foreground">
              {match.result?.type === "walkover" ? "Walkover" : "v"}
            </p>
          )}
        </div>
        <Player match={match} side="b" />
        {summary?.current && match.status === "live" && (
          <p className="col-span-3 mx-auto inline-flex items-center gap-3 rounded-md border border-border bg-secondary px-3 py-2 whitespace-nowrap">
            <span className="text-sm text-muted-foreground">
              {summary.current.label}
            </span>
            <span className="score text-2xl text-sport">
              {summary.current.a}
              <span className="mx-1.5 text-muted-foreground">-</span>
              {summary.current.b}
            </span>
          </p>
        )}
      </div>
      {(summary?.detail || match.venue || match.note) && (
        <footer className="flex flex-wrap justify-center gap-x-6 gap-y-1 px-4 pb-5 text-center text-muted-foreground">
          {summary?.detail && <span>{summary.detail}</span>}
          {match.note && <span>{match.note}</span>}
          {match.venue && <span>{match.venue}</span>}
        </footer>
      )}
    </article>
  );
}
