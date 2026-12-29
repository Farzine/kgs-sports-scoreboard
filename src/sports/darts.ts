import { z } from "zod";
import { compareKeys } from "./compare";
import type {
  DuelEngine,
  FieldEngine,
  FieldKey,
  Side,
  SportModule,
} from "./types";

const rulesSchema = z.object({
  /** "points" adds up turns. "x01" counts down from `start` to zero. */
  scoring: z.enum(["points", "x01"]),
  start: z.union([z.literal(301), z.literal(501)]),
  doubleOut: z.boolean(),
  /** Turns each player gets in a round. x01 rounds stop here too. */
  turns: z.number().int().min(1).max(30),
  /** Break level totals by the highest single turn. */
  countback: z.boolean(),
  bestOfLegs: z.union([z.literal(1), z.literal(3), z.literal(5), z.literal(7)]),
});
export type DartsRules = z.infer<typeof rulesSchema>;

const visit = z.number().int().min(0).max(999);

const entrySchema = z.object({
  turns: z.array(visit).max(30),
  absent: z.boolean(),
});
export type DartsEntry = z.infer<typeof entrySchema>;

const legSchema = z.object({
  a: z.array(visit).max(60),
  b: z.array(visit).max(60),
});
const scoreSchema = z.object({ legs: z.array(legSchema).max(7) });
export type DartsScore = z.infer<typeof scoreSchema>;

/** Totals up to 180 that three darts cannot make. */
const IMPOSSIBLE_TURNS = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179]);
/** Totals up to 170 that cannot be finished on a double. */
const NO_CHECKOUT = new Set([159, 162, 163, 165, 166, 168, 169]);

const turnIsPossible = (score: number) =>
  score <= 180 && !IMPOSSIBLE_TURNS.has(score);

export interface X01State {
  remaining: number;
  /** Turns used, including busts. */
  visits: number;
  finished: boolean;
  /** Indexes of turns that scored nothing because the player went bust. */
  busts: number[];
}

/** Counts down from the start score. A bust turn leaves the score unchanged. */
export function playX01(
  turns: number[],
  { start, doubleOut }: Pick<DartsRules, "start" | "doubleOut">,
): X01State {
  let remaining = start as number;
  const busts: number[] = [];
  let visits = 0;
  for (const [index, scored] of turns.entries()) {
    if (remaining === 0) break;
    visits++;
    const left = remaining - scored;
    const bust =
      left < 0 ||
      (doubleOut && left === 1) ||
      (doubleOut && left === 0 && (scored > 170 || NO_CHECKOUT.has(scored)));
    if (bust) busts.push(index);
    else remaining = left;
  }
  return { remaining, visits, finished: remaining === 0, busts };
}

function turnsProblem(turns: number[], rules: DartsRules): string | null {
  const bad = turns.find((turn) => !turnIsPossible(turn));
  if (bad !== undefined)
    return `${bad} is not a possible score for three darts.`;
  if (playX01(turns, rules).visits < turns.length)
    return "There is a turn after the player already finished.";
  return null;
}

const sum = (values: number[]) =>
  values.reduce((total, value) => total + value, 0);

function fieldKey(entry: DartsEntry, rules: DartsRules): FieldKey {
  if (entry.absent)
    return { key: [2, 0, 0], valid: false, absent: true, primary: "Absent" };
  if (rules.scoring === "x01") {
    const state = playX01(entry.turns, rules);
    const best = Math.max(
      0,
      ...entry.turns.filter((_, index) => !state.busts.includes(index)),
    );
    return {
      key: [
        state.finished ? 0 : 1,
        state.finished ? state.visits : state.remaining,
        rules.countback ? -best : 0,
      ],
      valid: true,
      primary: state.finished ? "Out" : String(state.remaining),
      detail: state.finished
        ? `Finished in ${state.visits} ${state.visits === 1 ? "turn" : "turns"}`
        : `${state.visits} of ${rules.turns} turns`,
    };
  }
  const best = Math.max(0, ...entry.turns);
  return {
    key: [1, -sum(entry.turns), rules.countback ? -best : 0],
    valid: true,
    primary: String(sum(entry.turns)),
    detail: entry.turns.length > 1 ? entry.turns.join(" + ") : undefined,
  };
}

const field: FieldEngine<DartsRules, DartsEntry> = {
  entrySchema,
  empty: () => ({ turns: [], absent: false }),

  impossible(entry, rules) {
    if (entry.absent && entry.turns.length > 0)
      return "An absent player cannot have a score.";
    if (entry.turns.length > rules.turns)
      return `Each player gets ${rules.turns} ${rules.turns === 1 ? "turn" : "turns"} in this round.`;
    return rules.scoring === "x01" ? turnsProblem(entry.turns, rules) : null;
  },

  incomplete(entry, rules) {
    if (entry.absent) return null;
    if (entry.turns.length === 0) return "has no score";
    if (rules.scoring === "x01" && playX01(entry.turns, rules).finished)
      return null;
    return entry.turns.length < rules.turns
      ? `has played ${entry.turns.length} of ${rules.turns} turns`
      : null;
  },

  keys(heats, rules) {
    const byEntry = new Map<string, FieldKey[]>();
    for (const heat of heats)
      for (const { entryId, data } of heat.entries)
        byEntry.set(entryId, [
          ...(byEntry.get(entryId) ?? []),
          fieldKey(data, rules),
        ]);
    // A player who throws in several runs keeps the best one.
    return new Map(
      [...byEntry].map(([entryId, keys]) => [
        entryId,
        keys.toSorted((x, y) => compareKeys(x.key, y.key))[0]!,
      ]),
    );
  },

  summary: fieldKey,
};

const legTarget = (rules: DartsRules) => Math.ceil(rules.bestOfLegs / 2);

export function legWinner(
  leg: DartsScore["legs"][number],
  rules: DartsRules,
): Side | null {
  if (playX01(leg.a, rules).finished) return "a";
  return playX01(leg.b, rules).finished ? "b" : null;
}

export function legsWon(score: DartsScore, rules: DartsRules) {
  const won = { a: 0, b: 0 };
  for (const leg of score.legs) {
    const winner = legWinner(leg, rules);
    if (winner) won[winner]++;
  }
  return won;
}

export function dartsMatchWinner(
  score: DartsScore,
  rules: DartsRules,
): Side | null {
  const won = legsWon(score, rules);
  if (won.a >= legTarget(rules)) return "a";
  return won.b >= legTarget(rules) ? "b" : null;
}

/** Adds a turn, opening the next leg when the last one is finished. */
export function addVisit(
  score: DartsScore,
  side: Side,
  scored: number,
  rules: DartsRules,
): DartsScore {
  if (dartsMatchWinner(score, rules)) return score;
  const legs = score.legs.map((leg) => ({ a: [...leg.a], b: [...leg.b] }));
  let current = legs.at(-1);
  if (!current || legWinner(current, rules)) {
    current = { a: [], b: [] };
    legs.push(current);
  }
  current[side].push(scored);
  return { legs };
}

/** Takes back the last turn of one side in the current leg. */
export function removeVisit(score: DartsScore, side: Side): DartsScore {
  const legs = score.legs.map((leg) => ({ a: [...leg.a], b: [...leg.b] }));
  const current = legs.at(-1);
  if (!current || current[side].length === 0) return score;
  current[side].pop();
  if (current.a.length === 0 && current.b.length === 0) legs.pop();
  return { legs };
}

const duel: DuelEngine<DartsRules, DartsScore> = {
  scoreSchema,
  empty: () => ({ legs: [] }),

  impossible(score, rules) {
    const won = { a: 0, b: 0 };
    for (const [index, leg] of score.legs.entries()) {
      const label = `Leg ${index + 1}`;
      if (won.a >= legTarget(rules) || won.b >= legTarget(rules))
        return `${label} was played after the match was decided.`;
      for (const side of ["a", "b"] as const) {
        const problem = turnsProblem(leg[side], rules);
        if (problem) return `${label}: ${problem}`;
      }
      if (playX01(leg.a, rules).finished && playX01(leg.b, rules).finished)
        return `${label} has two winners.`;
      if (Math.abs(leg.a.length - leg.b.length) > 1)
        return `${label}: players take turns, so one cannot be two turns ahead.`;
      const winner = legWinner(leg, rules);
      if (winner) won[winner]++;
      else if (index < score.legs.length - 1)
        return `${label} is not finished, but a later leg has scores.`;
    }
    return null;
  },

  evaluate(score, rules) {
    const impossible = duel.impossible(score, rules);
    if (impossible) return { ok: false, problems: [impossible] };
    const winner = dartsMatchWinner(score, rules);
    if (winner) return { ok: true, outcome: winner };
    return {
      ok: false,
      problems: [
        `No winner yet. The first to ${legTarget(rules)} ${legTarget(rules) === 1 ? "leg" : "legs"} wins.`,
      ],
    };
  },

  summary(score, rules) {
    const won = legsWon(score, rules);
    const leg = score.legs.at(-1);
    const playing = leg && !legWinner(leg, rules) ? leg : null;
    return {
      a: String(won.a),
      b: String(won.b),
      current: playing
        ? {
            label: `Leg ${score.legs.length}`,
            a: String(playX01(playing.a, rules).remaining),
            b: String(playX01(playing.b, rules).remaining),
          }
        : undefined,
    };
  },

  tally(score, rules) {
    const won = legsWon(score, rules);
    return { a: { scored: won.a, minor: 0 }, b: { scored: won.b, minor: 0 } };
  },
};

export const darts: SportModule<DartsRules, DartsScore, DartsEntry> = {
  sport: "darts",
  name: "Darts",
  entryNoun: "player",
  scoredNoun: "Legs",
  minorNoun: "",
  formats: ["rounds", "knockout"],
  groupRounds: { groups: [6, 4, 2], size: 4, through: 2 },
  tiebreakers: ["difference", "headToHead", "wins"],
  points: { win: 2, draw: 0, loss: 0 },
  rulesSchema,
  defaultRules: {
    scoring: "points",
    start: 301,
    doubleOut: false,
    turns: 3,
    countback: true,
    bestOfLegs: 3,
  },
  describeRules: (rules, format) => {
    const out = rules.doubleOut ? ", finish on a double" : "";
    if (format === "knockout")
      return `${rules.start}${out}, ${rules.bestOfLegs === 1 ? "one leg" : `best of ${rules.bestOfLegs} legs`}`;
    const turns = `${rules.turns} ${rules.turns === 1 ? "turn" : "turns"}`;
    return rules.scoring === "x01"
      ? `${rules.start}${out}, up to ${turns} each`
      : `Highest total from ${turns}`;
  },
  duel,
  field,
};
