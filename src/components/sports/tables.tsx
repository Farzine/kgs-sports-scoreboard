import { cn } from "@/lib/utils";
import type { CompetitionView } from "@/server/views";
import { sports } from "@/sports";
import { groupTables, type RoundTable as Table } from "@/tournament/field";
import { RoundTable } from "./round-table";
import { StandingsTable } from "./standings-table";

export const enteredIn = (competition: CompetitionView, round: number) =>
  new Set(
    competition.matches
      .filter((match) => match.stage === "round" && match.round === round)
      .flatMap((match) => match.field)
      .filter((slot) => slot.entered)
      .map((slot) => slot.entryId),
  );

/** One round: a single ranking, or one for each group. */
export function RoundTables({
  competition,
  tables,
  className,
}: {
  competition: CompetitionView;
  tables: ReturnType<typeof groupTables>;
  className?: string;
}) {
  return (
    <div className={cn("grid grid-cols-1 items-start gap-6", className)}>
      {tables.map((table) => (
        <section key={table.group}>
          {table.group && (
            <h4 className="mb-2 font-semibold">Group {table.group}</h4>
          )}
          <RoundTable
            table={table}
            entries={competition.entries}
            sport={competition.sport}
            entered={enteredIn(competition, table.round)}
          />
        </section>
      ))}
    </div>
  );
}

const isGrouped = (table: Table) => Boolean(table.rows[0]?.group);

export function Rounds({
  competition,
  only,
}: {
  competition: CompetitionView;
  only?: number;
}) {
  const list = competition.rounds.filter(
    (table) => only === undefined || table.round === only,
  );
  return (
    <div
      className={cn(
        "grid grid-cols-1 items-start gap-8",
        list.length > 1 && "lg:grid-cols-2",
      )}
    >
      {list.toReversed().map((table) => (
        <section
          key={table.round}
          className={cn(isGrouped(table) && "lg:col-span-full")}
        >
          <h3 className="mb-3 flex items-baseline justify-between text-lg">
            {table.final ? "Final round" : `Round ${table.round}`}
            <span className="text-sm font-normal text-muted-foreground">
              {table.complete ? "Closed" : "In progress"}
            </span>
          </h3>
          <RoundTables
            competition={competition}
            tables={groupTables(table)}
            className={cn(isGrouped(table) && "sm:grid-cols-2 xl:grid-cols-3")}
          />
        </section>
      ))}
    </div>
  );
}

/** Group tables or round rankings, whatever this format has. */
export function Standings({ competition }: { competition: CompetitionView }) {
  if (competition.rounds.length) return <Rounds competition={competition} />;
  const { tables, sport, entries, structure } = competition;
  const ways = {
    difference: "difference",
    scored: `${sports[sport].scoredNoun.toLowerCase()} scored`,
    minorDifference: "point difference",
    wins: "wins",
    headToHead: "the result between them",
    buchholz: "Buchholz score",
    sonnebornBerger: "Sonneborn-Berger score",
  };
  return (
    <>
      <div
        className={cn(
          "grid items-start gap-8",
          tables.length > 1 && "lg:grid-cols-2",
        )}
      >
        {tables.map((table) => (
          <StandingsTable
            key={table.key}
            table={table}
            entries={entries}
            sport={sport}
            heading={tables.length > 1}
          />
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-start gap-x-8 gap-y-2 text-sm text-muted-foreground">
        {tables.some((table) => table.qualifiers) && (
          <p className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="size-4 rounded-sm border-l-3 border-primary bg-primary/20"
            />
            Top {structure.qualifiersPerGroup} go on to the knockout
          </p>
        )}
        {structure.tiebreakers.length > 0 && (
          <details>
            <summary className="hover:text-foreground">
              What if points are level?
            </summary>
            <p className="mt-1.5 max-w-prose">
              Then{" "}
              {structure.tiebreakers.map((key) => ways[key]).join(", then ")}{" "}
              decides.
            </p>
          </details>
        )}
      </div>
    </>
  );
}
