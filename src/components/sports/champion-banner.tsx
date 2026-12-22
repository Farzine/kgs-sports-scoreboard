import { Crown, Trophy } from "lucide-react";
import { plural } from "@/lib/utils";
import type { ChampionshipRow } from "@/server/public";

/** The answer to "who is winning the whole thing?" in one look. */
export function ChampionBanner({
  rows,
  finished,
  total,
}: {
  rows: ChampionshipRow[];
  /** Events that are decided, out of all. */
  finished: number;
  total: number;
}) {
  const best = rows.filter((row) => row.rank === 1);
  const over = total > 0 && finished === total;
  const Icon = over ? Trophy : Crown;
  return (
    <div className="grid items-center gap-x-10 gap-y-6 rounded-lg border border-gold/50 bg-[color-mix(in_oklab,var(--gold)_13%,var(--background))] p-6 sm:p-8 md:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="flex items-center gap-5 sm:gap-7">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-gold text-background sm:size-24">
          <Icon className="size-8 sm:size-12" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-gold">
            {over ? "Overall champion" : "Overall leader"}
          </p>
          <p className="text-[clamp(1.6rem,1.1rem+2.4vw,3.25rem)] leading-[1.05] font-bold text-balance text-champion">
            {best.length
              ? best.map((row) => row.name).join(" and ")
              : "Nobody yet"}
          </p>
          {best[0] && (
            <p className="mt-1.5 text-muted-foreground">
              <span className="score text-2xl text-foreground">
                {best[0].points}
              </span>{" "}
              {best[0].points === 1 ? "point" : "points"}
            </p>
          )}
        </div>
      </div>
      <div>
        <p className="flex items-baseline justify-between">
          <span>
            <span className="score text-3xl">{finished}</span>
            <span className="text-muted-foreground"> of {total}</span>
          </span>
          <span className="text-sm text-muted-foreground">events decided</span>
        </p>
        <div
          role="progressbar"
          aria-label={`${finished} of ${plural(total, "event")} decided`}
          aria-valuenow={finished}
          aria-valuemax={total}
          className="mt-2 flex gap-1"
        >
          {Array.from({ length: total }, (_, index) => (
            <span
              key={index}
              className={`h-2.5 flex-1 rounded-full ${index < finished ? "bg-gold" : "bg-input/60"}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
