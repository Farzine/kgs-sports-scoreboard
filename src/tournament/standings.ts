import { sports, type Tiebreaker } from "@/sports";
import { decidedOrder, type CompetitionData, type MatchData } from "./types";

export interface StandingRow {
  entryId: string;
  /** Shared when every tie-break is level. */
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  minorScored: number;
  minorConceded: number;
  points: number;
  buchholz: number;
  sonnebornBerger: number;
}

type Totals = Omit<StandingRow, "rank">;

const emptyRow = (entryId: string): Totals => ({
  entryId,
  played: 0,
  won: 0,
  drawn: 0,
  lost: 0,
  scored: 0,
  conceded: 0,
  minorScored: 0,
  minorConceded: 0,
  points: 0,
  buchholz: 0,
  sonnebornBerger: 0,
});

/** Adds up finalised matches between the given entries. */
function totals(
  competition: CompetitionData,
  entryIds: string[],
  matches: MatchData[],
): Map<string, Totals> {
  const { points } = competition.structure;
  const rows = new Map(entryIds.map((id) => [id, emptyRow(id)]));
  const engine = sports[competition.sport].duel;
  const opponents: { id: string; versus: string; share: number }[] = [];

  for (const match of matches) {
    if (match.status !== "completed" || !match.result) continue;
    const [first, second] = match.sides.map((slot) => slot.entryId);

    if (match.result.type === "bye") {
      // A bye is worth a win in Swiss, but nobody was beaten.
      const row = rows.get((first ?? second)!);
      if (row && match.stage === "swiss") row.points += points.win;
      continue;
    }

    const a = first ? rows.get(first) : undefined;
    const b = second ? rows.get(second) : undefined;
    if (!a || !b) continue;

    a.played++;
    b.played++;
    if (engine && match.score && match.result.type === "played") {
      const tally = engine.tally(match.score, competition.rules);
      a.scored += tally.a.scored;
      a.conceded += tally.b.scored;
      a.minorScored += tally.a.minor;
      a.minorConceded += tally.b.minor;
      b.scored += tally.b.scored;
      b.conceded += tally.a.scored;
      b.minorScored += tally.b.minor;
      b.minorConceded += tally.a.minor;
    }

    const { outcome } = match.result;
    if (outcome === "a" || outcome === "b") {
      const [winner, loser] = outcome === "a" ? [a, b] : [b, a];
      winner.won++;
      winner.points += points.win;
      loser.lost++;
      loser.points += points.loss;
      opponents.push({ id: winner.entryId, versus: loser.entryId, share: 1 });
      opponents.push({ id: loser.entryId, versus: winner.entryId, share: 0 });
    } else if (outcome === "draw") {
      a.drawn++;
      b.drawn++;
      a.points += points.draw;
      b.points += points.draw;
      opponents.push({ id: a.entryId, versus: b.entryId, share: 0.5 });
      opponents.push({ id: b.entryId, versus: a.entryId, share: 0.5 });
    } else {
      opponents.push({ id: a.entryId, versus: b.entryId, share: 0 });
      opponents.push({ id: b.entryId, versus: a.entryId, share: 0 });
    }
  }

  for (const { id, versus, share } of opponents) {
    const theirPoints = rows.get(versus)!.points;
    rows.get(id)!.buchholz += theirPoints;
    rows.get(id)!.sonnebornBerger += theirPoints * share;
  }
  return rows;
}

const measures: Record<
  Exclude<Tiebreaker, "headToHead">,
  (row: Totals) => number
> = {
  difference: (row) => row.scored - row.conceded,
  scored: (row) => row.scored,
  minorDifference: (row) => row.minorScored - row.minorConceded,
  wins: (row) => row.won,
  buchholz: (row) => row.buchholz,
  sonnebornBerger: (row) => row.sonnebornBerger,
};

/** Splits a list into runs with the same value, highest value first. */
function splitBy(rows: Totals[], value: (row: Totals) => number): Totals[][] {
  const groups = new Map<number, Totals[]>();
  for (const row of rows) {
    // Half points add up exactly, but keep other fractions comparable.
    const key = Math.round(value(row) * 1000);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups].sort(([x], [y]) => y - x).map(([, group]) => group);
}

export function computeStandings(
  competition: CompetitionData,
  entryIds: string[],
  matches: MatchData[],
  tieKey: string,
): StandingRow[] {
  const rows = totals(competition, entryIds, matches);

  /** Applies tie-breaks in order. Whoever is still together shares a rank. */
  function resolve(tied: Totals[], rules: Tiebreaker[]): Totals[][] {
    if (tied.length < 2) return [tied];
    const [rule, ...rest] = rules;
    if (!rule) {
      const order = decidedOrder(
        competition,
        tieKey,
        tied.map((row) => row.entryId),
      );
      return order
        ? order.map((id) => [tied.find((row) => row.entryId === id)!])
        : [tied];
    }

    let groups: Totals[][];
    if (rule === "headToHead") {
      const ids = tied.map((row) => row.entryId);
      const table = totals(
        competition,
        ids,
        matches.filter((match) =>
          match.sides.every(
            (slot) => slot.entryId && ids.includes(slot.entryId),
          ),
        ),
      );
      groups = splitBy(tied, (row) => table.get(row.entryId)!.points);
    } else {
      groups = splitBy(tied, measures[rule]);
    }
    // Whoever the direct results leave level is compared again among themselves.
    const next = rule === "headToHead" && groups.length > 1 ? rules : rest;
    return groups.flatMap((group) => resolve(group, next));
  }

  const ranked: StandingRow[] = [];
  const groups = splitBy([...rows.values()], (row) => row.points).flatMap(
    (group) => resolve(group, competition.structure.tiebreakers),
  );
  for (const group of groups) {
    const rank = ranked.length + 1;
    for (const row of group) ranked.push({ ...row, rank });
  }
  return ranked;
}

/** Entries sharing a rank inside the first `places`, or across that line. */
export function openTies(rows: StandingRow[], places: number): string[][] {
  const byRank = Map.groupBy(rows, (row) => row.rank);
  return [...byRank]
    .filter(([rank, group]) => group.length > 1 && rank <= places)
    .map(([, group]) => group.map((row) => row.entryId));
}
