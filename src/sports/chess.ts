import { z } from "zod";
import {
  otherSide,
  type DuelEngine,
  type Side,
  type SportModule,
} from "./types";

const side = z.enum(["a", "b"]);

const rulesSchema = z.object({
  timeControl: z.string().trim().min(1).max(40),
  allowAbandoned: z.boolean(),
});
export type ChessRules = z.infer<typeof rulesSchema>;

const scoreSchema = z.object({
  /** Which side has the white pieces. */
  white: side,
  result: z.enum(["white", "black", "draw", "abandoned"]).nullable(),
  /** Winner of the tie-break game. Knockout only. */
  tiebreak: side.nullable(),
  pgn: z.string().max(20_000),
  link: z.union([
    z.literal(""),
    z.url({ protocol: /^https$/, error: "Use a full https:// link." }),
  ]),
});
export type ChessScore = z.infer<typeof scoreSchema>;

function winner(score: ChessScore): Side | null {
  if (score.result === "white") return score.white;
  if (score.result === "black") return otherSide(score.white);
  return null;
}

const duel: DuelEngine<ChessRules, ChessScore> = {
  scoreSchema,
  empty: () => ({
    white: "a",
    result: null,
    tiebreak: null,
    pgn: "",
    link: "",
  }),

  impossible(score, rules) {
    if (score.result === "abandoned" && !rules.allowAbandoned)
      return "This competition does not allow abandoned games.";
    if (score.tiebreak && winner(score))
      return "A tie-break is only needed when the game has no winner.";
    return null;
  },

  evaluate(score, rules, { mustDecide }) {
    const impossible = duel.impossible(score, rules);
    if (impossible) return { ok: false, problems: [impossible] };
    if (!score.result)
      return { ok: false, problems: ["Choose the result of the game."] };

    const won = winner(score);
    if (won) return { ok: true, outcome: won };
    if (mustDecide)
      return score.tiebreak
        ? { ok: true, outcome: score.tiebreak }
        : {
            ok: false,
            problems: ["No winner yet. Choose who won the tie-break game."],
          };
    if (score.tiebreak)
      return {
        ok: false,
        problems: ["Tie-break games are only used in knockout matches."],
      };
    return { ok: true, outcome: score.result === "draw" ? "draw" : "none" };
  },

  summary(score) {
    const won = winner(score);
    if (won) return { a: won === "a" ? "1" : "0", b: won === "b" ? "1" : "0" };
    if (score.result === "draw")
      return {
        a: "½",
        b: "½",
        detail: score.tiebreak ? "Decided by tie-break" : undefined,
      };
    if (score.result === "abandoned")
      return {
        a: "0",
        b: "0",
        detail: score.tiebreak ? "Decided by tie-break" : "Abandoned",
      };
    return { a: "–", b: "–" };
  },

  tally: () => ({
    a: { scored: 0, minor: 0 },
    b: { scored: 0, minor: 0 },
  }),
};

export const chess: SportModule<ChessRules, ChessScore> = {
  sport: "chess",
  name: "Chess",
  entryNoun: "player",
  scoredNoun: "",
  minorNoun: "",
  formats: ["groups_knockout", "swiss", "round_robin", "knockout"],
  doubleElimination: true,
  tiebreakers: ["buchholz", "sonnebornBerger", "headToHead", "wins"],
  points: { win: 1, draw: 0.5, loss: 0 },
  rulesSchema,
  defaultRules: { timeControl: "10 min + 5 sec", allowAbandoned: false },
  describeRules: (rules) => `Time control ${rules.timeControl}`,
  duel,
};
