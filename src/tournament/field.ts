import { fieldEngine } from "@/sports";
import { compareKeys } from "@/sports/compare";
import { decidedOrder, type CompetitionData, type MatchData } from "./types";

export interface FieldRow {
  entryId: string;
  /** Shared by level entries. */
  rank: number;
  valid: boolean;
  primary: string;
  detail?: string;
  absent: boolean;
  /** Null until the round is closed. */
  qualified: boolean | null;
}

export interface RoundTable {
  round: number;
  complete: boolean;
  final: boolean;
  /** How many places go through before ties are considered. */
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
  if (cut.mode === "none" || entrants <= finalSize) return 0;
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

export function computeRound(
  competition: CompetitionData,
  round: number,
  matches: MatchData[],
): RoundTable {
  const heats = matches.filter(
    (match) => match.stage === "round" && match.round === round,
  );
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
        rank: order ? rank + index : rank,
        valid: value.valid,
        primary: value.primary,
        detail: value.detail,
        absent: value.absent ?? false,
        qualified: null,
      });
    }
  }

  const complete =
    heats.length > 0 && heats.every((heat) => heat.status === "completed");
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
  const level = (rank: number) => rows.filter((row) => row.rank === rank);
  if (cut === 0) {
    // The podium has to be clear, also between finalists without a result.
    // Someone absent from the only round does not take part in it at all.
    if (complete && rows.some((row) => row.valid))
      table.openTies = [1, 2, 3]
        .map(level)
        .filter(
          (tied) =>
            tied.length > 1 && (round > 1 || tied.some((row) => !row.absent)),
        )
        .map((tied) => tied.map((row) => row.entryId));
    return table;
  }

  const lastIn = rows[cut - 1]!;
  const firstOut = rows[cut]!;
  if (!complete) return table;

  if (
    lastIn.rank === firstOut.rank &&
    lastIn.valid &&
    competition.structure.cutTies === "decider"
  )
    table.openTies = [level(lastIn.rank).map((row) => row.entryId)];
  else
    for (const row of rows)
      // Nobody goes through without a valid result, even to fill a place.
      row.qualified = row.valid && row.rank <= lastIn.rank;
  return table;
}
