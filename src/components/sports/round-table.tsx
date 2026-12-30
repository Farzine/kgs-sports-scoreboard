import { cn, plural } from "@/lib/utils";
import type { EntryView } from "@/server/views";
import type { Sport } from "@/sports";
import { formatTime, parseTime } from "@/sports/nfs";
import type { RoundTable as Table } from "@/tournament/field";
import { Score } from "./match-card";

/** Everyone in one ranked round, with a line where the places run out. */
export function RoundTable({
  table,
  entries,
  sport,
  entered,
  columns = 1,
}: {
  table: Table;
  entries: EntryView[];
  sport: Sport;
  /** Entries that already have a result. */
  entered: Set<string>;
  columns?: 1 | 2;
}) {
  const names = new Map(entries.map((entry) => [entry.id, entry.name]));
  const rows = [
    ...table.rows.filter((row) => entered.has(row.entryId)),
    ...table.rows.filter((row) => !entered.has(row.entryId)),
  ];
  const leader = sport === "nfs" ? parseTime(rows[0]?.primary ?? "") : null;
  const gap = (primary: string) => {
    const time = parseTime(primary);
    return leader && time && time > leader
      ? `+${formatTime(time - leader)}`
      : null;
  };
  const lastIn = table.complete
    ? rows.filter((row) => row.qualified).length
    : table.cut;

  return (
    <ol
      data-sport={sport}
      className={cn(
        "overflow-hidden rounded-lg border border-border bg-card",
        columns > 1 && "grid auto-cols-fr grid-flow-col phone:block",
      )}
      style={
        columns > 1
          ? { gridTemplateRows: `repeat(${Math.ceil(rows.length / 2)}, auto)` }
          : undefined
      }
    >
      {rows.map((row, index) => {
        const done = entered.has(row.entryId);
        const medal =
          table.final && table.complete && row.valid && row.rank <= 3
            ? ["text-gold", "text-silver", "text-bronze"][row.rank - 1]
            : null;
        const inside = table.cut > 0 && index < lastIn;
        return (
          <li key={row.entryId}>
            <div
              className={cn(
                "flex items-center gap-3 px-4 py-2.5",
                index > 0 && "border-t border-border",
                inside && done && "shadow-[inset_3px_0_var(--primary)]",
                table.complete &&
                  row.qualified === false &&
                  "text-muted-foreground",
              )}
            >
              <span
                className={cn(
                  "w-7 text-right score text-lg",
                  medal ??
                    (inside && done ? "text-primary" : "text-muted-foreground"),
                )}
              >
                {done ? row.rank : ""}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  data-fit
                  className="block truncate font-medium tv:text-lg tv:leading-tight phone:whitespace-normal"
                >
                  {names.get(row.entryId)}
                </span>
                {done && row.detail && (
                  <span
                    data-fit
                    className="block text-sm text-muted-foreground first-letter:uppercase"
                  >
                    {row.detail}
                  </span>
                )}
              </span>
              {done && row.valid && gap(row.primary) && (
                <span className="score text-base font-medium text-muted-foreground max-[22rem]:hidden">
                  {gap(row.primary)}
                </span>
              )}
              {done ? (
                <Score
                  value={row.primary}
                  className={cn(
                    "text-2xl",
                    !row.valid && "text-lg text-muted-foreground",
                  )}
                />
              ) : (
                <span className="text-sm text-muted-foreground">To play</span>
              )}
            </div>
            {table.cut > 0 && index === lastIn - 1 && (
              <p className="border-y border-dashed border-primary/60 bg-secondary px-4 py-1.5 text-sm font-medium text-primary">
                {table.complete
                  ? `${plural(lastIn, "player")} through to ${row.group ? "the next round" : `round ${table.round + 1}`}`
                  : `Top ${table.cut} go through`}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
