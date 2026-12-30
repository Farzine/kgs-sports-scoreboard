import { z } from "zod";
import {
  FORMATS,
  SPORTS,
  TIEBREAKERS,
  type Format,
  type Outcome,
  type Sport,
} from "@/sports";

/** Ranked rounds in groups. The best of each group go to the next round. */
const groupCutSchema = z
  .object({
    mode: z.literal("groups"),
    /** Groups in each round. The final, with everyone left, comes after. */
    groups: z.array(z.number().int().min(2).max(16)).min(1).max(5),
    /** Most entries in a group of the first round. */
    size: z.number().int().min(2).max(100),
    /** How many of each group go through. */
    through: z.number().int().min(1).max(50),
  })
  .superRefine((cut, context) => {
    const refuse = (path: (string | number)[], message: string) =>
      context.addIssue({ code: "custom", path, message });
    if (cut.size <= cut.through)
      refuse(["size"], "A group needs more players than go through.");
    for (const [index, { count, most }] of groupPlan(cut).entries())
      if (count > most)
        refuse(
          ["groups", index],
          `Too few players are left for ${count} groups in round ${index + 1}.`,
        );
  });
export type GroupCut = z.infer<typeof groupCutSchema>;

/** What every round before the final looks like when all groups are full. */
export const groupPlan = ({ groups, size, through }: Omit<GroupCut, "mode">) =>
  groups.map((count, index) => {
    const players = index ? groups[index - 1]! * through : count * size;
    return {
      count,
      players,
      /** With more groups than this, nobody would be out in some of them. */
      most: index ? Math.floor(players / (through + 1)) : 16,
    };
  });

export const structureSchema = z.object({
  /** Groups and round robin. */
  groupCount: z.number().int().min(1).max(16),
  /** The number of groups follows the number of entries. */
  autoGroups: z.boolean(),
  qualifiersPerGroup: z.number().int().min(1).max(8),
  /** Everyone in a group meets twice. */
  doubleRound: z.boolean(),
  points: z.object({
    win: z.number().min(0).max(10),
    draw: z.number().min(0).max(10),
    loss: z.number().min(0).max(10),
  }),
  tiebreakers: z.array(z.enum(TIEBREAKERS)).max(TIEBREAKERS.length),
  /** Knockout. With "double", everyone may lose once. */
  elimination: z.enum(["single", "double"]),
  /** A match for third place. Single elimination only. */
  thirdPlace: z.boolean(),
  /** Swiss. */
  swissRounds: z.number().int().min(1).max(15),
  /** Ranked rounds. */
  cut: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("none") }),
    z.object({
      mode: z.literal("percent"),
      value: z.number().int().min(1).max(99),
    }),
    z.object({
      mode: z.literal("count"),
      value: z.number().int().min(1).max(500),
    }),
    groupCutSchema,
  ]),
  /** When this many or fewer remain, their round is the final. */
  finalSize: z.number().int().min(2).max(100),
  /** On a tie at the cut: everyone tied goes through, or play a decider. */
  cutTies: z.enum(["include", "decider"]),
  /** 0 means everyone plays together. */
  heatSize: z.number().int().min(0).max(100),
  runs: z.number().int().min(1).max(10),
});
export type Structure = z.infer<typeof structureSchema>;

export const defaultStructure = (
  points: Structure["points"],
  tiebreakers: Structure["tiebreakers"],
): Structure => ({
  groupCount: 4,
  autoGroups: true,
  qualifiersPerGroup: 2,
  doubleRound: false,
  points,
  tiebreakers,
  elimination: "single",
  thirdPlace: true,
  swissRounds: 5,
  cut: { mode: "percent", value: 50 },
  finalSize: 4,
  cutTies: "include",
  heatSize: 0,
  runs: 1,
});

export const sportSchema = z.enum(SPORTS);
export const formatSchema = z.enum(FORMATS);

export interface CompetitionData {
  sport: Sport;
  format: Format;
  rules: unknown;
  structure: Structure;
  tieDecisions: TieDecisions;
}

/** The settings of ranked rounds in groups, or null for any other format. */
export const groupCut = ({
  format,
  structure: { cut },
}: Pick<CompetitionData, "format" | "structure">) =>
  format === "rounds" && cut.mode === "groups" ? cut : null;

/**
 * Orders set by an organiser when every tie-break is level, by table. Each one
 * counts only for exactly the entries it was made for.
 */
export type TieDecisions = Record<string, string[][]>;

export const sameEntries = (x: string[], y: string[]) =>
  x.length === y.length && x.every((id) => y.includes(id));

/** The decided order of a set of level entries, if there is one. */
export const decidedOrder = (
  { tieDecisions }: Pick<CompetitionData, "tieDecisions">,
  key: string,
  tied: string[],
) => tieDecisions[key]?.find((order) => sameEntries(order, tied));

export interface EntryData {
  id: string;
  seed: number;
  /** "A", "B" and so on. An organiser can set it before the draw. */
  group: string | null;
}

export type Source =
  | { type: "entry"; entryId: string }
  | { type: "winner"; matchKey: string }
  | { type: "loser"; matchKey: string }
  | { type: "group"; group: string; place: number }
  | { type: "bye" };

export interface SideSlot {
  source: Source;
  entryId: string | null;
  /** An organiser put this entry here, whatever the source says. */
  fixed?: string;
}

export interface FieldSlot {
  entryId: string;
  data: unknown;
  version: number;
}

export type Stage = "group" | "knockout" | "swiss" | "round" | "extra";
export type MatchStatus = "scheduled" | "live" | "completed";

export interface MatchResult {
  /** Null for ranked rounds, which have an order instead of a winner. */
  outcome: Outcome | null;
  type: "played" | "walkover" | "bye";
}

export interface MatchData {
  /** Unique in the competition, e.g. "KO-R1-M2". Sources refer to it. */
  key: string;
  stage: Stage;
  /** Order of play: every source of a knockout match has a lower round. */
  round: number;
  group: string | null;
  /** Order inside the round. */
  position: number;
  thirdPlace: boolean;
  /** Two for a duel, none for a ranked round. */
  sides: SideSlot[];
  /** Everyone in a ranked round. */
  field: FieldSlot[];
  status: MatchStatus;
  score: unknown;
  result: MatchResult | null;
}

export type BracketPart = "upper" | "lower" | "final";
const PARTS: Record<string, BracketPart> = {
  U: "upper",
  L: "lower",
  F: "final",
};

/** Where a match of a double elimination belongs. Null for any other match. */
export function bracketPart({
  key,
}: Pick<MatchData, "key">): { part: BracketPart; number: number } | null {
  const [, letter, number] = /^KO-([ULF])(\d+)/.exec(key) ?? [];
  return letter ? { part: PARTS[letter]!, number: Number(number) } : null;
}

export const isByeMatch = ({ sides }: Pick<MatchData, "sides">) =>
  sides.some((side) => side.source.type === "bye");

export const isDuel = (match: MatchData) => match.stage !== "round";

/** True once somebody has entered something that would be lost. */
export function hasProgress(match: MatchData) {
  if (match.result?.type === "bye") return false;
  return (
    match.status !== "scheduled" ||
    match.score !== null ||
    match.field.some((slot) => slot.version > 0)
  );
}

export const winnerOf = (match: MatchData): string | null =>
  match.status !== "completed"
    ? null
    : match.result?.outcome === "a"
      ? (match.sides[0]?.entryId ?? null)
      : match.result?.outcome === "b"
        ? (match.sides[1]?.entryId ?? null)
        : null;

export const loserOf = (match: MatchData): string | null =>
  match.status !== "completed" || match.result?.type === "bye"
    ? null
    : match.result?.outcome === "a"
      ? (match.sides[1]?.entryId ?? null)
      : match.result?.outcome === "b"
        ? (match.sides[0]?.entryId ?? null)
        : null;

export function newMatch(
  match: Pick<MatchData, "key" | "stage" | "round" | "position"> &
    Partial<MatchData>,
): MatchData {
  return {
    group: null,
    thirdPlace: false,
    sides: [],
    field: [],
    status: "scheduled",
    score: null,
    result: null,
    ...match,
  };
}
