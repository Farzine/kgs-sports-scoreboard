import type { ChessScore } from "@/sports/chess";
import { computeStandings } from "./standings";
import {
  newMatch,
  type CompetitionData,
  type EntryData,
  type MatchData,
} from "./types";

interface Player {
  id: string;
  points: number;
  whites: number;
  blacks: number;
  hadBye: boolean;
  met: Set<string>;
}

/**
 * Pairs one Swiss round. Players meet others on the same score, nobody meets
 * twice, and an odd player out gets the bye once at most.
 */
export function pairSwissRound(
  competition: CompetitionData,
  entries: EntryData[],
  history: MatchData[],
  round: number,
): MatchData[] {
  const seeds = new Map(entries.map((entry) => [entry.id, entry.seed]));
  const players = new Map<string, Player>(
    entries.map(({ id }) => [
      id,
      {
        id,
        points: 0,
        whites: 0,
        blacks: 0,
        hadBye: false,
        met: new Set<string>(),
      },
    ]),
  );
  const standings = computeStandings(
    competition,
    entries.map((entry) => entry.id),
    history,
    "swiss",
  );
  for (const row of standings) players.get(row.entryId)!.points = row.points;
  for (const match of history) {
    const [a, b] = match.sides.map((side) =>
      side.entryId ? players.get(side.entryId) : undefined,
    );
    if (match.result?.type === "bye") {
      const player = a ?? b;
      if (player) player.hadBye = true;
    } else if (a && b) {
      a.met.add(b.id);
      b.met.add(a.id);
      // The colours can be swapped at the board.
      const swapped =
        (match.score as Partial<ChessScore> | null)?.white === "b";
      (swapped ? b : a).whites++;
      (swapped ? a : b).blacks++;
    }
  }

  const order = [...players.values()].sort(
    (x, y) => y.points - x.points || seeds.get(x.id)! - seeds.get(y.id)!,
  );

  let bye: Player | null = null;
  if (order.length % 2) {
    const index = order.findLastIndex((player) => !player.hadBye);
    bye = order.splice(index === -1 ? order.length - 1 : index, 1)[0]!;
  }

  const pairs = pair(order, false) ?? pair(order, true)!;
  const colours = pairs.map(([first, second], index): [string, string] => {
    // Side A has white. Give it to whoever is owed it.
    const swap =
      first.whites - first.blacks > second.whites - second.blacks ||
      (first.whites - first.blacks === second.whites - second.blacks &&
        index % 2 === 1);
    return swap ? [second.id, first.id] : [first.id, second.id];
  });
  return swissMatches(round, colours, bye?.id);
}

/** The matches of one round. The first of each pair is side A. */
export function swissMatches(
  round: number,
  pairs: [string, string][],
  bye?: string,
): MatchData[] {
  const matches = pairs.map((pair, index) =>
    newMatch({
      key: `SW-R${round}-M${index + 1}`,
      stage: "swiss",
      round,
      position: index + 1,
      sides: pair.map((entryId) => ({
        source: { type: "entry", entryId },
        entryId,
      })),
    }),
  );
  if (bye)
    matches.push(
      newMatch({
        key: `SW-R${round}-M${matches.length + 1}`,
        stage: "swiss",
        round,
        position: matches.length + 1,
        sides: [
          { source: { type: "entry", entryId: bye }, entryId: bye },
          { source: { type: "bye" }, entryId: null },
        ],
        status: "completed",
        result: { outcome: "a", type: "bye" },
      }),
    );
  return matches;
}

/** Backtracking pairing. Gives up after a fixed effort and returns null. */
function pair(
  order: Player[],
  allowRepeat: boolean,
): [Player, Player][] | null {
  let effort = 20_000;

  function search(rest: Player[]): [Player, Player][] | null {
    const [first, ...others] = rest;
    if (!first) return [];
    if (effort-- <= 0) return null;

    // In a score group the top half meets the bottom half.
    const level = others.filter((player) => player.points === first.points);
    const half = Math.floor((level.length + 1) / 2);
    const candidates = [
      ...level.slice(Math.max(half - 1, 0)),
      ...level.slice(0, Math.max(half - 1, 0)).reverse(),
      ...others.filter((player) => player.points !== first.points),
    ];
    for (const candidate of candidates) {
      if (!allowRepeat && first.met.has(candidate.id)) continue;
      const tail = search(others.filter((player) => player !== candidate));
      if (tail) return [[first, candidate], ...tail];
    }
    return null;
  }

  return search(order);
}
