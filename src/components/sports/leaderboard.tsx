import { Emblem } from "@/components/brand/emblem";
import { cn } from "@/lib/utils";
import type { ChampionshipRow } from "@/server/public";
import type { PointsScheme } from "@/tournament/leaderboard";
import { Place } from "./event-board";

const PLACES = ["Won", "Second in", "Third in"];

/** How many points a place is worth, as a key to the table. */
export function PointsKey({ points }: { points: PointsScheme }) {
  return (
    <ul
      aria-label="How points are earned"
      className="flex flex-wrap gap-2 text-sm"
    >
      {(
        [
          [1, points.first],
          [2, points.second],
          [3, points.third],
        ] as const
      ).map(([place, amount]) => (
        <li
          key={place}
          className="flex h-9 items-center gap-2 rounded-full border border-border bg-card pr-3.5 pl-1.5"
        >
          <Place place={place} />
          <span className="score text-base">+{amount}</span>
        </li>
      ))}
      {points.participation > 0 && (
        <li className="flex h-9 items-center gap-2 rounded-full border border-border bg-card px-3.5">
          Taking part
          <span className="score text-base">+{points.participation}</span>
        </li>
      )}
    </ul>
  );
}

/** The championship across all sports. */
export function Leaderboard({ rows }: { rows: ChampionshipRow[] }) {
  const most = rows[0]?.points || 1;
  return (
    <ol className="overflow-hidden rounded-lg border border-border bg-card">
      {rows.map((row, index) => (
        <li
          key={row.id}
          className={cn(
            "relative flex items-center gap-3 px-4 py-3 sm:gap-5",
            index > 0 && "border-t border-border",
          )}
        >
          {/* The points as a bar behind the row. */}
          <span
            aria-hidden
            className={cn(
              "absolute inset-y-0 left-0",
              row.rank === 1 ? "bg-gold/15" : "bg-foreground/5",
            )}
            style={{ width: `${(row.points / most) * 100}%` }}
          />
          <span className="relative flex w-8 shrink-0 justify-center">
            {row.rank <= 3 ? (
              <Place
                place={row.rank as 1 | 2 | 3}
                className="size-8 text-base"
              />
            ) : (
              <span className="score text-xl text-muted-foreground">
                {row.rank}
              </span>
            )}
          </span>
          <span className="relative min-w-0 flex-1">
            <span
              className={cn(
                "block font-semibold break-words",
                row.rank === 1 && "text-lg text-champion",
              )}
            >
              {row.name}
            </span>
            {row.detail && (
              <span className="block text-sm text-muted-foreground">
                {row.detail}
              </span>
            )}
          </span>
          {/* What the points came from: the event, with the medal on it. */}
          <span className="relative flex flex-wrap justify-end gap-3">
            {row.achievements.map((item) => {
              const said = `${PLACES[item.place - 1]} ${item.competition}`;
              return (
                <span key={item.competition} title={said} className="relative">
                  <Emblem sport={item.sport} className="size-9" />
                  <span className="absolute -right-1.5 -bottom-1" aria-hidden>
                    <Place
                      place={item.place as 1 | 2 | 3}
                      className="size-5 text-xs"
                    />
                  </span>
                  <span className="sr-only">{said}</span>
                </span>
              );
            })}
          </span>
          <span className="relative w-14 shrink-0 text-right">
            <span className="score text-3xl">{row.points}</span>
            <span className="sr-only">
              {row.points === 1 ? " point" : " points"}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
