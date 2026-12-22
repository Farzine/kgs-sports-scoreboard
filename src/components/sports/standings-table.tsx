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
  const { scoredNoun, sport: key } = sports[sport];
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
      <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-lg border border-border bg-card">
        <thead>
          <tr className="text-xs text-muted-foreground [&_th]:px-2 [&_th]:py-2.5 [&_th]:text-right [&_th]:font-medium">
            <th scope="col" className="w-10">
              <span className="sr-only">Place</span>
            </th>
            <th scope="col" className="!text-left">
              {key === "chess" ? "Player" : "Name"}
            </th>
            <th scope="col">
              <abbr title="Played" className="no-underline">
                P
              </abbr>
            </th>
            <th scope="col">
              <abbr title="Won" className="no-underline">
                W
              </abbr>
            </th>
            <th scope="col" className={wide}>
              <abbr title="Drawn" className="no-underline">
                D
              </abbr>
            </th>
            <th scope="col" className={wide}>
              <abbr title="Lost" className="no-underline">
                L
              </abbr>
            </th>
            {scoredNoun && (
              <>
                <th scope="col" className={wide}>
                  <abbr title={`${scoredNoun} for`} className="no-underline">
                    {scoredNoun[0]}F
                  </abbr>
                </th>
                <th scope="col" className={wide}>
                  <abbr
                    title={`${scoredNoun} against`}
                    className="no-underline"
                  >
                    {scoredNoun[0]}A
                  </abbr>
                </th>
                <th scope="col">
                  <abbr
                    title={`${scoredNoun} difference`}
                    className="no-underline"
                  >
                    {scoredNoun[0]}D
                  </abbr>
                </th>
              </>
            )}
            {swiss && (
              <th scope="col">
                <abbr
                  title="Buchholz: the points of all opponents added up"
                  className="no-underline"
                >
                  Buch.
                </abbr>
              </th>
            )}
            <th scope="col" className="!pr-4">
              <abbr title="Points" className="no-underline">
                Pts
              </abbr>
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
                  "[&_td]:border-t [&_td]:border-border [&_td]:px-2 [&_td]:py-2.5",
                  through && "bg-secondary/60",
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
                    <td className={cn("text-right score font-medium", wide)}>
                      {row.scored}
                    </td>
                    <td className={cn("text-right score font-medium", wide)}>
                      {row.conceded}
                    </td>
                    <td className="text-right score font-medium">
                      {signed(row.scored - row.conceded)}
                    </td>
                  </>
                )}
                {swiss && (
                  <td className="text-right score font-medium">
                    {row.buchholz}
                  </td>
                )}
                <td className="!pr-4 text-right score text-lg">{row.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
