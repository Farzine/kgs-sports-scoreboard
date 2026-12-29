import type { z } from "zod";

/** In order of priority. Every list of sports or competitions follows it. */
export const SPORTS = [
  "table-tennis",
  "fifa",
  "chess",
  "nfs",
  "darts",
] as const;
export type Sport = (typeof SPORTS)[number];

/** Sorts anything that belongs to a sport by the priority of its sport. */
export const bySport = (x: { sport: Sport }, y: { sport: Sport }) =>
  SPORTS.indexOf(x.sport) - SPORTS.indexOf(y.sport);

/** An event keeps its sports in the order in which they were ticked. */
export const inOrder = (chosen: readonly Sport[]) =>
  SPORTS.filter((sport) => chosen.includes(sport));

export const FORMATS = [
  "groups_knockout",
  "knockout",
  "round_robin",
  "swiss",
  "rounds",
] as const;
export type Format = (typeof FORMATS)[number];

export type Side = "a" | "b";
/** "none" means the game counts as played but nobody scores, e.g. abandoned. */
export type Outcome = Side | "draw" | "none";

export type Verdict =
  { ok: true; outcome: Outcome } | { ok: false; problems: string[] };

export interface DuelSummary {
  a: string;
  b: string;
  /** Extra line, e.g. "4-3 on penalties" or "11-8, 9-11, 11-6". */
  detail?: string;
  /** Points inside the current game or leg, when there is one. */
  current?: { label: string; a: string; b: string };
}

export interface Tally {
  /** Goals, games or legs. */
  scored: number;
  /** Points inside games, for sports that have them. */
  minor: number;
}

export interface DuelContext {
  /** Knockout matches must produce a winner. */
  mustDecide: boolean;
}

/** Scoring for a match between two sides. */
export interface DuelEngine<Rules, Score> {
  scoreSchema: z.ZodType<Score>;
  empty(rules: Rules): Score;
  /** The reason a score can never occur, or null. Runs on every save. */
  impossible(score: Score, rules: Rules): string | null;
  /** The official result, or everything that stops it from being final. */
  evaluate(score: Score, rules: Rules, context: DuelContext): Verdict;
  summary(score: Score, rules: Rules): DuelSummary;
  tally(score: Score, rules: Rules): Record<Side, Tally>;
}

export interface FieldKey {
  /** Compared left to right, lower first. Equal keys are a tie. */
  key: number[];
  /** False when there is no valid result, e.g. DNF or absent. */
  valid: boolean;
  /** Never took part, so earns nothing for participation. */
  absent?: boolean;
  /** The number people came to see, e.g. "1:42.310" or "87". */
  primary: string;
  detail?: string;
}

export interface FieldHeat<Entry> {
  entries: { entryId: string; data: Entry }[];
}

/** Scoring for a round where many entries are ranked together. */
export interface FieldEngine<Rules, Entry> {
  entrySchema: z.ZodType<Entry>;
  empty(rules: Rules): Entry;
  impossible(entry: Entry, rules: Rules): string | null;
  /** Why this entry is not ready for the round to close, or null. */
  incomplete(entry: Entry, rules: Rules): string | null;
  /** Combines every heat of one round into one sort key per entry. */
  keys(heats: FieldHeat<Entry>[], rules: Rules): Map<string, FieldKey>;
  summary(
    entry: Entry,
    rules: Rules,
  ): Pick<FieldKey, "primary" | "detail" | "valid">;
}

export const TIEBREAKERS = [
  "difference",
  "scored",
  "minorDifference",
  "wins",
  "headToHead",
  "buchholz",
  "sonnebornBerger",
] as const;
export type Tiebreaker = (typeof TIEBREAKERS)[number];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each sport narrows these
type Any = any;

export interface SportModule<Rules = Any, Score = Any, Entry = Any> {
  sport: Sport;
  name: string;
  /** What one entry is called, e.g. "player" or "driver". */
  entryNoun: string;
  /** What `Tally` counts, e.g. "Goals". Empty when standings do not show it. */
  scoredNoun: string;
  minorNoun: string;
  formats: readonly [Format, ...Format[]];
  /** Its knockout can also be played as a double elimination. */
  doubleElimination?: true;
  /**
   * Ranked rounds can be driven in groups. These are the groups before the
   * final, the size of the first ones and how many go through from each.
   */
  groupRounds?: { groups: number[]; size: number; through: number };
  /** A new competition starts with these groups. */
  startsInGroups?: true;
  tiebreakers: readonly Tiebreaker[];
  points: { win: number; draw: number; loss: number };
  rulesSchema: z.ZodType<Rules>;
  defaultRules: Rules;
  /** One line that tells spectators how it is played. */
  describeRules(rules: Rules, format: Format): string;
  duel?: DuelEngine<Rules, Score>;
  field?: FieldEngine<Rules, Entry>;
}

export const otherSide = (side: Side): Side => (side === "a" ? "b" : "a");
