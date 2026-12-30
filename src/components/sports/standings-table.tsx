import { cn } from "@/lib/utils";
import type { EntryView, TableView } from "@/server/views";
import { sports, type Sport } from "@/sports";

const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

/** Group, round robin or Swiss standings. */
export function StandingsTable({
  table,
  entries,
  sport,
  heading = true,
}: {
  table: TableView;
  entries: EntryView[];
  sport: Sport;
  heading?: boolean;
}) {
  const names = new Map(entries.map((entry) => [entry.id, entry.name]));
  const { scoredNoun } = sports[sport];
  const swiss = table.key === "swiss";
  const wide = "hidden sm:table-cell";
  return (
    <div data-sport={sport} className="min-w-0">
      {heading && (
        <h3 className="mb-2 flex items-baseline justify-between gap-3 text-lg">
          {table.name}
          {table.complete && (
            <span className="text-sm font-normal text-muted-foreground">
              Complete
            </span>
          )}
        </h3>
      )}
      <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-lg border border-border bg-card tv:text-xl tv:leading-tight phone:text-lg">
        <thead>
          <tr className="text-xs text-muted-foreground [&_th]:px-2 [&_th]:py-2.5 [&_th]:text-right [&_th]:font-medium tv:[&_th]:whitespace-nowrap">
            <th scope="col" className="w-10">
              <span className="sr-only">Place</span>
            </th>
            <th scope="col" className="!text-left">
              Player
            </th>
            <th scope="col">Played</th>
            <th scope="col">Won</th>
            <th scope="col" className={wide}>
              Drawn
            </th>
            <th scope="col" className={wide}>
              Lost
            </th>
            {scoredNoun && (
              <>
                <th scope="col" className={wide}>
                  {scoredNoun}
                </th>
                <th scope="col">
                  <abbr title="Difference" className="no-underline">
                    +/–
                  </abbr>
                </th>
              </>
            )}
            {swiss && (
              <th scope="col" className="max-sm:hidden">
                <abbr
                  title="Buchholz: the points of all opponents added up"
                  className="no-underline"
                >
                  Tie-break
                </abbr>
              </th>
            )}
            <th scope="col" className="!pr-4 text-foreground">
              Points
            </th>
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, index) => {
            const through = index < table.qualifiers;
            return (
              <tr
                key={row.entryId}
                className={cn(
                  "[&_td]:border-t [&_td]:border-border [&_td]:px-2 [&_td]:py-2.5 tv:[&_td]:py-2",
                  through && "bg-primary/12",
                )}
              >
                <td
                  className={cn(
                    "text-right score",
                    through
                      ? "text-primary shadow-[inset_3px_0_var(--primary)]"
                      : "text-muted-foreground",
                  )}
                >
                  {row.rank}
                </td>
                <td
                  data-fit
                  className="w-full max-w-0 truncate font-medium"
                  title={names.get(row.entryId)}
                >
                  {names.get(row.entryId)}
                </td>
                <td className="text-right score font-medium text-muted-foreground">
                  {row.played}
                </td>
                <td className="text-right score font-medium">{row.won}</td>
                <td className={cn("text-right score font-medium", wide)}>
                  {row.drawn}
                </td>
                <td className={cn("text-right score font-medium", wide)}>
                  {row.lost}
                </td>
                {scoredNoun && (
                  <>
                    <td
                      className={cn(
                        "text-right score font-medium whitespace-nowrap",
                        wide,
                      )}
                    >
                      {row.scored}:{row.conceded}
                    </td>
                    <td className="text-right score font-medium">
                      {signed(row.scored - row.conceded)}
                    </td>
                  </>
                )}
                {swiss && (
                  <td className="text-right score font-medium max-sm:hidden">
                    {row.buchholz}
                  </td>
                )}
                <td className="!pr-4 text-right score text-lg tv:text-xl">
                  {row.points}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
