import { MapPin } from "lucide-react";
import Link from "next/link";
import { Emblem } from "@/components/brand/emblem";
import { cn } from "@/lib/utils";
import type { MatchView } from "@/server/views";
import type { Side } from "@/sports";
import { MatchState, Pieces, Score, Won } from "./match-card";

/** A chess game has no score to show until it is over. */
const hasScore = ({ summary }: MatchView) =>
  summary !== null && summary.a !== "–";

function Player({ match, side }: { match: MatchView; side: Side }) {
  const player = match.sides[side === "a" ? 0 : 1]!;
  const won = match.winner === side;
  const lost = match.winner !== null && !won;
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-2 text-balance",
        side === "a" ? "items-end text-right" : "items-start text-left",
        // There the names stand above the score, with room for one line.
        hasScore(match) && "tv:items-center tv:text-center",
      )}
    >
      <span
        data-fit
        className={cn(
          "max-w-full sporty text-[clamp(0.8125rem,0.2rem+3.2cqi,3rem)] leading-none break-words hyphens-auto",
          hasScore(match)
            ? "tv:text-[clamp(1.0625rem,0.2rem+4.4cqi,3.5rem)]"
            : "tv:text-[clamp(1.25rem,0.3rem+5cqi,4rem)]",
          lost && "text-muted-foreground",
          won && "text-champion",
          !player.known && "text-xl font-medium text-muted-foreground",
        )}
      >
        {player.name}
      </span>
      {won && (
        <span className="flex items-center gap-2 font-semibold text-primary">
          <Won /> Winner
        </span>
      )}
      <Pieces match={match} side={side} />
    </div>
  );
}

/** A flap of the board with one number on it. */
const Plate = ({
  value,
  size,
  long,
}: {
  value: string;
  size: string;
  long: boolean;
}) => (
  <span
    className={cn(
      "relative inline-grid place-items-center overflow-hidden rounded-md border border-border bg-background px-[0.16em] py-[0.08em] shadow-[inset_0_0.06em_0_rgb(255_255_255/0.07)]",
      !long && "min-w-[1.02em]",
      size,
    )}
  >
    <Score value={value} />
    {/* The gap between the two halves of the flap. */}
    <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-black/45" />
  </span>
);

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
  const summary = hasScore(match) ? match.summary : null;
  const long = summary && Math.max(summary.a.length, summary.b.length) > 4;
  const size = long
    ? "text-[clamp(1.4rem,0.6rem+3.7cqi,3.75rem)]"
    : "text-[clamp(2.5rem,0.9rem+7.8cqi,8rem)]";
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
      className="group @container relative isolate overflow-hidden rounded-lg border border-border bg-card transition-colors has-[a:hover]:border-sport"
    >
      <span
        aria-hidden
        className="absolute inset-0 -z-10 opacity-35 patterned"
      />
      <header className="flex items-center justify-between gap-4 border-b border-border bg-card/70 px-4 py-3 sm:px-6">
        <span className="flex min-w-0 items-center gap-3">
          <Emblem sport={match.sport} className="size-9" />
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
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 px-2.5 py-7 lg:py-9 @sm:gap-4 @sm:px-4 @2xl:gap-8 @2xl:px-6",
          summary && "tv:grid-cols-2 tv:gap-x-8 tv:gap-y-5 tv:py-6",
        )}
      >
        <Player match={match} side="a" />
        <div
          className={cn("text-center", summary && "tv:order-1 tv:col-span-2")}
        >
          {summary ? (
            <p
              className={cn(
                "flex items-center justify-center gap-[0.18em]",
                long && "flex-col sm:flex-row",
              )}
              aria-label={`${summary.a} to ${summary.b}`}
            >
              <Plate value={summary.a} long={Boolean(long)} size={size} />
              <span
                aria-hidden
                className={cn(
                  "size-1.5 shrink-0 rounded-full bg-sport sm:size-2.5",
                  match.status === "live" && "animate-live",
                )}
              />
              <Plate value={summary.b} long={Boolean(long)} size={size} />
            </p>
          ) : (
            <p className="text-2xl font-semibold text-muted-foreground">
              {match.result?.type === "walkover" ? "Walkover" : "v"}
            </p>
          )}
        </div>
        <Player match={match} side="b" />
        {summary?.current && match.status === "live" && (
          <p className="col-span-3 mx-auto inline-flex items-center gap-3 rounded-md border border-border bg-secondary px-3 py-2 whitespace-nowrap tv:order-2 tv:col-span-2">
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
          {match.venue && (
            <span className="flex items-center gap-1.5">
              <MapPin className="size-4" aria-hidden />
              {match.venue}
            </span>
          )}
        </footer>
      )}
    </article>
  );
}
