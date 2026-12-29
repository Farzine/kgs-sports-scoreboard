import { fieldEngine } from "@/sports";
import { compareKeys } from "@/sports/compare";
import {
  decidedOrder,
  groupCut,
  type CompetitionData,
  type MatchData,
} from "./types";

export interface FieldRow {
  entryId: string;
  /** Set when only the group counts. Then `rank` is the place in the group. */
  group: string | null;
  /** Shared by level entries. */
  rank: number;
  valid: boolean;
  primary: string;
  detail?: string;
  absent: boolean;
  /** Null until the round, or the group, is closed. */
  qualified: boolean | null;
}

export interface RoundTable {
  round: number;
  complete: boolean;
  final: boolean;
  /** How many places go through, from each group if there are any. */
  cut: number;
  rows: FieldRow[];
  /** Level entries an organiser has to separate before the round counts. */
  openTies: string[][];
}

/** How many of `entrants` go through under the competition's cut rule. */
export function cutSize(
  { structure }: Pick<CompetitionData, "structure">,
  entrants: number,
) {
  const { cut, finalSize } = structure;
  if (cut.mode === "none" || cut.mode === "groups" || entrants <= finalSize)
    return 0;
  // "The best 8 go through" is over once 8 are left: they play the final.
  if (cut.mode === "count")
    return entrants > cut.value && cut.value > 1 ? cut.value : 0;
  const wanted = Math.min(
    Math.ceil((entrants * cut.value) / 100),
    entrants - 1,
  );
  // Nobody can play a round alone, so this one decides.
  return wanted > 1 ? wanted : 0;
}

const isClosed = (heats: MatchData[]) =>
  heats.length > 0 && heats.every((heat) => heat.status === "completed");

/** Everyone in these heats, best first. */
function rankHeats(
  competition: CompetitionData,
  round: number,
  heats: MatchData[],
  group: string | null,
) {
  const engine = fieldEngine(competition.sport);
  const keys = engine.keys(
    heats.map((heat) => ({ entries: heat.field })),
    competition.rules,
  );
  const sorted = [...keys].sort(([, x], [, y]) => compareKeys(x.key, y.key));

  const rows: FieldRow[] = [];
  while (rows.length < sorted.length) {
    const best = sorted[rows.length]![1].key;
    const level = sorted
      .slice(rows.length)
      .filter(([, value]) => compareKeys(value.key, best) === 0)
      .map(([entryId]) => entryId);
    const order = decidedOrder(competition, `round:${round}`, level);
    const rank = rows.length + 1;
    for (const [index, entryId] of (order ?? level).entries()) {
      const value = keys.get(entryId)!;
      rows.push({
        entryId,
        group,
        rank: order ? rank + index : rank,
        valid: value.valid,
        primary: value.primary,
        detail: value.detail,
        absent: value.absent ?? false,
        qualified: null,
      });
    }
  }
  return rows;
}

const atRank = (rows: FieldRow[], rank: number) =>
  rows.filter((row) => row.rank === rank);

/** Marks who goes through, or returns those an organiser has to separate. */
function applyCut(
  { structure }: CompetitionData,
  rows: FieldRow[],
  cut: number,
): string[][] {
  const lastIn = rows[Math.min(cut, rows.length) - 1]!;
  if (
    lastIn.rank === rows[cut]?.rank &&
    lastIn.valid &&
    structure.cutTies === "decider"
  )
    return [atRank(rows, lastIn.rank).map((row) => row.entryId)];
  for (const row of rows)
    // Nobody goes through without a valid result, even to fill a place.
    row.qualified = row.valid && row.rank <= lastIn.rank;
  return [];
}

/** A round in groups, or null when its groups do not lead to another round. */
function computeGroups(
  competition: CompetitionData,
  round: number,
  heats: MatchData[],
): RoundTable | null {
  const cut = groupCut(competition);
  const groups = Map.groupBy(heats, (heat) => heat.group);
  if (!cut || groups.size < 2) return null;
  const table: RoundTable = {
    round,
    complete: isClosed(heats),
    final: false,
    cut: cut.through,
    rows: [],
    openTies: [],
  };
  for (const [group, mine] of groups) {
    const rows = rankHeats(competition, round, mine, group);
    if (isClosed(mine))
      table.openTies.push(...applyCut(competition, rows, cut.through));
    table.rows.push(...rows);
  }
  // Nobody can play a round alone, so everyone is ranked together instead.
  const over =
    table.complete &&
    !table.openTies.length &&
    table.rows.filter((row) => row.qualified).length < 2;
  return over ? null : table;
}

/** One table for each group, or the whole round when it has no groups. */
export const groupTables = (table: RoundTable) =>
  [...Map.groupBy(table.rows, (row) => row.group)].map(([group, rows]) => ({
    ...table,
    group,
    rows,
    complete: group
      ? rows.some((row) => row.qualified !== null)
      : table.complete,
  }));

export function computeRound(
  competition: CompetitionData,
  round: number,
  matches: MatchData[],
): RoundTable {
  const heats = matches.filter(
    (match) => match.stage === "round" && match.round === round,
  );
  const groups = computeGroups(competition, round, heats);
  if (groups) return groups;

  const rows = rankHeats(competition, round, heats, null);
  const complete = isClosed(heats);
  // With fewer than two results nobody could meet in another round.
  const last = complete && rows.filter((row) => row.valid).length < 2;
  const cut = last ? 0 : cutSize(competition, rows.length);
  const table: RoundTable = {
    round,
    complete,
    final: cut === 0,
    cut,
    rows,
    openTies: [],
  };
  if (cut === 0) {
    // The podium has to be clear, also between finalists without a result.
    // Someone absent from the only round does not take part in it at all.
    if (complete && rows.some((row) => row.valid))
      table.openTies = [1, 2, 3]
        .map((rank) => atRank(rows, rank))
        .filter(
          (tied) =>
            tied.length > 1 && (round > 1 || tied.some((row) => !row.absent)),
        )
        .map((tied) => tied.map((row) => row.entryId));
    return table;
  }

  if (complete) table.openTies = applyCut(competition, rows, cut);
  return table;
}
