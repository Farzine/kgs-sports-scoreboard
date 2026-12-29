import { z } from "zod";
import type { DuelEngine, SportModule, Verdict } from "./types";

const goals = z.number().int().min(0).max(99);
const pair = z.object({ a: goals, b: goals });

const rulesSchema = z.object({
  extraTime: z.boolean(),
  penalties: z.boolean(),
  halfMinutes: z.number().int().min(2).max(45),
});
export type FifaRules = z.infer<typeof rulesSchema>;

const scoreSchema = z.object({
  goals: pair,
  /** Goals scored during extra time only. */
  extra: pair.nullable(),
  pens: pair.nullable(),
});
export type FifaScore = z.infer<typeof scoreSchema>;

/** Goals after normal and extra time. Penalties are not goals. */
export function fifaTotal({ goals, extra }: FifaScore) {
  return { a: goals.a + (extra?.a ?? 0), b: goals.b + (extra?.b ?? 0) };
}

const isLevel = (score: { a: number; b: number }) => score.a === score.b;

const duel: DuelEngine<FifaRules, FifaScore> = {
  scoreSchema,
  empty: () => ({ goals: { a: 0, b: 0 }, extra: null, pens: null }),

  impossible(score) {
    if (score.extra && !isLevel(score.goals))
      return "Extra time is only played when normal time ends level.";
    if (score.pens && !isLevel(fifaTotal(score)))
      return "Penalties are only taken when the score is level.";
    return null;
  },

  evaluate(score, rules, { mustDecide }): Verdict {
    const impossible = duel.impossible(score, rules);
    if (impossible) return { ok: false, problems: [impossible] };

    if (!mustDecide && (score.extra || score.pens))
      return {
        ok: false,
        problems: [
          "Extra time and penalties are only used in knockout matches.",
        ],
      };

    const total = fifaTotal(score);
    if (!isLevel(total))
      return { ok: true, outcome: total.a > total.b ? "a" : "b" };
    if (!mustDecide) return { ok: true, outcome: "draw" };

    if (rules.extraTime && !score.extra)
      return { ok: false, problems: ["Level score. Enter extra time."] };
    if (!rules.penalties)
      return {
        ok: false,
        problems: ["Level score. A knockout match needs a winner."],
      };
    if (!score.pens)
      return {
        ok: false,
        problems: ["Level score. Enter the penalty shootout."],
      };
    if (isLevel(score.pens))
      return {
        ok: false,
        problems: ["A penalty shootout cannot end level."],
      };
    return { ok: true, outcome: score.pens.a > score.pens.b ? "a" : "b" };
  },

  summary(score) {
    const total = fifaTotal(score);
    const detail = score.pens
      ? `${score.pens.a}-${score.pens.b} on penalties`
      : score.extra
        ? "After extra time"
        : undefined;
    return { a: String(total.a), b: String(total.b), detail };
  },

  tally(score) {
    const total = fifaTotal(score);
    return {
      a: { scored: total.a, minor: 0 },
      b: { scored: total.b, minor: 0 },
    };
  },
};

export const fifa: SportModule<FifaRules, FifaScore> = {
  sport: "fifa",
  name: "FIFA",
  entryNoun: "player",
  scoredNoun: "Goals",
  minorNoun: "",
  formats: ["groups_knockout", "knockout", "round_robin"],
  doubleElimination: true,
  tiebreakers: ["difference", "scored", "headToHead", "wins"],
  points: { win: 3, draw: 1, loss: 0 },
  rulesSchema,
  defaultRules: { extraTime: false, penalties: true, halfMinutes: 6 },
  describeRules: (rules, format) => {
    const halves = `Two halves of ${rules.halfMinutes} minutes`;
    if (format === "round_robin") return halves;
    if (rules.extraTime && rules.penalties)
      return `${halves}, then extra time and penalties in the knockout`;
    if (rules.penalties)
      return `${halves}, straight to penalties in the knockout`;
    return rules.extraTime ? `${halves}, extra time in the knockout` : halves;
  },
  duel,
};
