import { cn } from "@/lib/utils";
import type { CompetitionView } from "@/server/views";
import { sports } from "@/sports";
import { RoundTable } from "./round-table";
import { StandingsTable } from "./standings-table";

const enteredIn = (competition: CompetitionView, round: number) =>
  new Set(
    competition.matches
      .filter((match) => match.stage === "round" && match.round === round)
      .flatMap((match) => match.field)
      .filter((slot) => slot.entered)
      .map((slot) => slot.entryId),
  );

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
        "grid items-start gap-8",
        list.length > 1 && "lg:grid-cols-2",
      )}
    >
      {list.toReversed().map((table) => (
        <section key={table.round}>
          <h3 className="mb-3 flex items-baseline justify-between text-lg">
            {table.final ? "Final round" : `Round ${table.round}`}
            <span className="text-sm font-normal text-muted-foreground">
              {table.complete ? "Closed" : "In progress"}
            </span>
          </h3>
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
      <p className="mt-6 max-w-2xl text-sm text-muted-foreground">
        {tables.some((table) => table.qualifiers) &&
          `The top ${structure.qualifiersPerGroup} of each group reach the knockout. `}
        {structure.tiebreakers.length > 0 &&
          `Level on points: ${structure.tiebreakers.map((key) => ways[key]).join(", then ")}.`}
      </p>
    </>
  );
}
