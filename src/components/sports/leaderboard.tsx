import { Emblem } from "@/components/brand/emblem";
import { cn } from "@/lib/utils";
import type { ChampionshipRow } from "@/server/public";

const MEDALS = [
  ["gold", "bg-gold"],
  ["silver", "bg-silver"],
  ["bronze", "bg-bronze"],
] as const;
const PLACES = ["Won", "Second in", "Third in"];

/** The championship across all sports. */
export function Leaderboard({
  rows,
  compact = false,
}: {
  rows: ChampionshipRow[];
  compact?: boolean;
}) {
  return (
    <ol className="overflow-hidden rounded-lg border border-border bg-card">
      {rows.map((row, index) => (
        <li
          key={row.id}
          className={cn(
            "flex items-center gap-3 px-4 py-3 sm:gap-4",
            index > 0 && "border-t border-border",
            row.rank === 1 && "bg-secondary",
          )}
        >
          <span
            className={cn(
              "w-7 shrink-0 text-right score text-xl",
              row.rank === 1 ? "text-primary" : "text-muted-foreground",
            )}
          >
            {row.rank}
          </span>
          <span className="min-w-0 flex-1">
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
          {!compact && (
            <span className="hidden gap-1.5 md:flex">
              {row.achievements.map((item) => (
                <span
                  key={item.competition}
                  title={`${PLACES[item.place - 1]} ${item.competition}`}
                >
                  <Emblem sport={item.sport} className="size-7" />
                  <span className="sr-only">
                    {PLACES[item.place - 1]} {item.competition}
                  </span>
                </span>
              ))}
            </span>
          )}
          <span className="flex shrink-0 gap-2">
            {MEDALS.map(
              ([medal, colour]) =>
                row[medal] > 0 && (
                  <span
                    key={medal}
                    className="flex items-center gap-1.5 text-sm"
                    title={`${row[medal]} ${medal}`}
                  >
                    <span
                      className={cn("size-3 rotate-45 rounded-[2px]", colour)}
                      aria-hidden
                    />
                    <span className="score font-medium">{row[medal]}</span>
                    <span className="sr-only">{medal}</span>
                  </span>
                ),
            )}
          </span>
          <span className="w-16 shrink-0 text-right">
            <span className="score text-2xl">{row.points}</span>
            <span className="ml-1 text-xs text-muted-foreground">pts</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
