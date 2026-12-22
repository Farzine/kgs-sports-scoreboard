import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { MatchView } from "@/server/views";
import type { ChessScore } from "@/sports/chess";
import {
  legWinner,
  playX01,
  type DartsRules,
  type DartsScore,
} from "@/sports/darts";
import type { FifaScore } from "@/sports/fifa";
import { formatTime, type NfsRun, type NfsScore } from "@/sports/nfs";
import {
  gameWinner,
  type TableTennisRules,
  type TableTennisScore,
} from "@/sports/table-tennis";

const cell = "px-3 py-3 text-center";

/** A grid with one row per player and one column per game, leg or phase. */
function Breakdown({
  title,
  match,
  columns,
}: {
  title: string;
  match: MatchView;
  columns: {
    head: string;
    a: ReactNode;
    b: ReactNode;
    winner?: string | null;
  }[];
}) {
  return (
    <section>
      <h2 className="mb-4 sporty text-heading">{title}</h2>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full">
          <thead>
            <tr className="text-sm text-muted-foreground">
              <th scope="col" className="px-4 text-left font-medium">
                <span className="sr-only">Player</span>
              </th>
              {columns.map((column) => (
                <th
                  key={column.head}
                  scope="col"
                  className={cn(cell, "font-medium whitespace-nowrap")}
                >
                  {column.head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(["a", "b"] as const).map((side, index) => (
              <tr key={side} className="border-t border-border">
                <th scope="row" className="min-w-32 px-4 text-left font-medium">
                  {match.sides[index]!.name}
                </th>
                {columns.map((column) => (
                  <td
                    key={column.head}
                    className={cn(
                      cell,
                      "score text-xl font-medium",
                      column.winner &&
                        (column.winner === side
                          ? "font-semibold text-champion"
                          : "text-muted-foreground"),
                    )}
                  >
                    {column[side]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const Facts = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="grid gap-x-8 sm:grid-cols-2">
    {items.map(([name, value]) => (
      <div
        key={name}
        className="flex justify-between gap-4 border-b border-border py-3"
      >
        <dt className="text-muted-foreground">{name}</dt>
        <dd className="text-right font-medium">{value}</dd>
      </div>
    ))}
  </dl>
);

const time = (value: number | null) => (value ? formatTime(value) : "–");

/** What happened inside the match, told the way each sport tells it. */
export function MatchDetails({
  match,
  rules,
}: {
  match: MatchView;
  rules: unknown;
}) {
  if (!match.sides.length || match.score === null) return null;
  switch (match.sport) {
    case "table-tennis": {
      const { games } = match.score as TableTennisScore;
      if (!games.length) return null;
      return (
        <Breakdown
          title="Game by game"
          match={match}
          columns={games.map((game, index) => ({
            head: `Game ${index + 1}`,
            ...game,
            winner: gameWinner(game, rules as TableTennisRules),
          }))}
        />
      );
    }
    case "fifa": {
      const score = match.score as FifaScore;
      if (!score.extra && !score.pens) return null;
      return (
        <Breakdown
          title="How it was decided"
          match={match}
          columns={[
            { head: "Normal time", ...score.goals },
            ...(score.extra ? [{ head: "Extra time", ...score.extra }] : []),
            ...(score.pens
              ? [{ head: "Penalties", ...score.pens, winner: match.winner }]
              : []),
          ]}
        />
      );
    }
    case "darts": {
      const { legs } = match.score as DartsScore;
      return (
        <div className="space-y-10">
          {legs.map((leg, index) => (
            <Breakdown
              key={index}
              title={`Leg ${index + 1}`}
              match={match}
              columns={[
                ...Array.from(
                  { length: Math.max(leg.a.length, leg.b.length) },
                  (_, turn) => ({
                    head: `Turn ${turn + 1}`,
                    a: leg.a[turn] ?? "",
                    b: leg.b[turn] ?? "",
                  }),
                ),
                {
                  head: "Left",
                  a: playX01(leg.a, rules as DartsRules).remaining,
                  b: playX01(leg.b, rules as DartsRules).remaining,
                  winner: legWinner(leg, rules as DartsRules),
                },
              ]}
            />
          ))}
        </div>
      );
    }
    case "nfs": {
      const { a, b } = match.score as NfsScore;
      const both = (read: (run: NfsRun) => ReactNode) => ({
        a: read(a),
        b: read(b),
      });
      return (
        <Breakdown
          title="Race details"
          match={match}
          columns={[
            { head: "Race time", ...both((run) => time(run.timeMs)) },
            { head: "Penalty", ...both((run) => time(run.penaltyMs)) },
            { head: "Best lap", ...both((run) => time(run.bestLapMs)) },
            { head: "Car", ...both((run) => run.vehicle || "–") },
          ]}
        />
      );
    }
    case "chess": {
      const { pgn, link } = match.score as ChessScore;
      if (!pgn && !link) return null;
      return (
        <section>
          <h2 className="mb-4 sporty text-heading">The game</h2>
          {pgn && (
            <p className="max-w-prose rounded-lg border border-border bg-card p-5 whitespace-pre-wrap">
              {pgn}
            </p>
          )}
          {link && (
            <a
              href={link}
              rel="noreferrer nofollow"
              target="_blank"
              className="mt-4 inline-block font-semibold text-primary underline-offset-4 hover:underline"
            >
              Open the game in a new tab
            </a>
          )}
        </section>
      );
    }
  }
}

/** Each run of a race round, with the car and the best lap. */
export function RunDetails({ match }: { match: MatchView }) {
  if (match.sport !== "nfs") return null;
  const runs = match.field.filter((slot) => slot.entered);
  if (!runs.length) return null;
  return (
    <section>
      <h2 className="mb-4 sporty text-heading">Every run</h2>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full whitespace-nowrap">
          <thead>
            <tr className="text-left text-sm text-muted-foreground [&_th]:px-4 [&_th]:py-3 [&_th]:font-medium">
              <th scope="col">Driver</th>
              <th scope="col">Car</th>
              <th scope="col" className="!text-right">
                Race time
              </th>
              <th scope="col" className="!text-right">
                Penalty
              </th>
              <th scope="col" className="!text-right">
                Best lap
              </th>
            </tr>
          </thead>
          <tbody>
            {runs.map((slot) => {
              const run = slot.data as NfsRun;
              return (
                <tr
                  key={slot.entryId}
                  className="border-t border-border [&_td]:px-4 [&_td]:py-2.5"
                >
                  <th scope="row" className="px-4 text-left font-medium">
                    {slot.name}
                  </th>
                  <td>{run.vehicle || "–"}</td>
                  <td className="text-right score text-lg">
                    {run.status === "finished"
                      ? time(run.timeMs)
                      : slot.primary}
                  </td>
                  <td className="text-right score text-lg font-medium">
                    {time(run.penaltyMs)}
                  </td>
                  <td className="text-right score text-lg font-medium">
                    {time(run.bestLapMs)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export { Facts };
