import { z } from "zod";
import type { DuelEngine, Side, SportModule } from "./types";

const points = z.number().int().min(0).max(99);

const rulesSchema = z.object({
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5), z.literal(7)]),
  pointsToWin: z.number().int().min(5).max(21),
  winBy: z.union([z.literal(1), z.literal(2)]),
});
export type TableTennisRules = z.infer<typeof rulesSchema>;

const scoreSchema = z.object({
  /** The last game may still be in progress. */
  games: z.array(z.object({ a: points, b: points })).max(7),
});
export type TableTennisScore = z.infer<typeof scoreSchema>;
type Game = TableTennisScore["games"][number];

/** Winner of a finished game, or null while it is being played. */
export function gameWinner(game: Game, rules: TableTennisRules): Side | null {
  const high = Math.max(game.a, game.b);
  const lead = Math.abs(game.a - game.b);
  if (high < rules.pointsToWin || lead < rules.winBy) return null;
  return game.a > game.b ? "a" : "b";
}

/** 12-5 cannot happen: the game ended at 11-5. */
function gameIsPossible(game: Game, rules: TableTennisRules) {
  const high = Math.max(game.a, game.b);
  const lead = Math.abs(game.a - game.b);
  if (rules.winBy === 1)
    return (
      high <= rules.pointsToWin && !(lead === 0 && high === rules.pointsToWin)
    );
  return high <= rules.pointsToWin || lead <= 2;
}

export const isDeuce = (game: Game, rules: TableTennisRules) =>
  rules.winBy === 2 && game.a === game.b && game.a >= rules.pointsToWin - 1;

export function gamesWon(score: TableTennisScore, rules: TableTennisRules) {
  const won = { a: 0, b: 0 };
  for (const game of score.games) {
    const winner = gameWinner(game, rules);
    if (winner) won[winner]++;
  }
  return won;
}

const target = (rules: TableTennisRules) => Math.ceil(rules.bestOf / 2);

export function matchWinner(
  score: TableTennisScore,
  rules: TableTennisRules,
): Side | null {
  const won = gamesWon(score, rules);
  if (won.a >= target(rules)) return "a";
  return won.b >= target(rules) ? "b" : null;
}

/** Adds one point, opening the next game when the last one is finished. */
export function addPoint(
  score: TableTennisScore,
  side: Side,
  rules: TableTennisRules,
): TableTennisScore {
  if (matchWinner(score, rules)) return score;
  const games = score.games.map((game) => ({ ...game }));
  let current = games.at(-1);
  if (!current || gameWinner(current, rules)) {
    current = { a: 0, b: 0 };
    games.push(current);
  }
  current[side]++;
  return { games };
}

/** Takes back one point from the current game. */
export function removePoint(
  score: TableTennisScore,
  side: Side,
): TableTennisScore {
  const games = score.games.map((game) => ({ ...game }));
  const current = games.at(-1);
  if (!current || current[side] === 0) return score;
  current[side]--;
  if (current.a === 0 && current.b === 0) games.pop();
  return { games };
}

const duel: DuelEngine<TableTennisRules, TableTennisScore> = {
  scoreSchema,
  empty: () => ({ games: [] }),

  impossible(score, rules) {
    const won = { a: 0, b: 0 };
    for (const [index, game] of score.games.entries()) {
      const label = `Game ${index + 1} (${game.a}-${game.b})`;
      if (won.a >= target(rules) || won.b >= target(rules))
        return `${label} was played after the match was decided.`;
      if (!gameIsPossible(game, rules))
        return `${label} is not a possible score. A game ends at ${rules.pointsToWin} points${rules.winBy === 2 ? ", or when one side leads by two" : ""}.`;
      const winner = gameWinner(game, rules);
      if (winner) won[winner]++;
      else if (index < score.games.length - 1)
        return `${label} is not finished, but a later game has points.`;
    }
    return null;
  },

  evaluate(score, rules) {
    const impossible = duel.impossible(score, rules);
    if (impossible) return { ok: false, problems: [impossible] };
    const winner = matchWinner(score, rules);
    if (winner) return { ok: true, outcome: winner };
    return {
      ok: false,
      problems: [
        `No winner yet. The first to ${target(rules)} ${target(rules) === 1 ? "game" : "games"} wins.`,
      ],
    };
  },

  summary(score, rules) {
    const won = gamesWon(score, rules);
    const finished = score.games.filter((game) => gameWinner(game, rules));
    const last = score.games.at(-1);
    const playing = last && !gameWinner(last, rules) ? last : null;
    return {
      a: String(won.a),
      b: String(won.b),
      detail:
        finished.map((game) => `${game.a}-${game.b}`).join(", ") || undefined,
      current: playing
        ? {
            label: isDeuce(playing, rules)
              ? "Deuce"
              : `Game ${score.games.length}`,
            a: String(playing.a),
            b: String(playing.b),
          }
        : undefined,
    };
  },

  tally(score, rules) {
    const won = gamesWon(score, rules);
    const sum = (side: Side) =>
      score.games.reduce((total, game) => total + game[side], 0);
    return {
      a: { scored: won.a, minor: sum("a") },
      b: { scored: won.b, minor: sum("b") },
    };
  },
};

export const tableTennis: SportModule<TableTennisRules, TableTennisScore> = {
  sport: "table-tennis",
  name: "Table tennis",
  entryNoun: "player",
  scoredNoun: "Games",
  minorNoun: "Points",
  formats: ["groups_knockout", "knockout", "round_robin"],
  doubleElimination: true,
  tiebreakers: ["headToHead", "difference", "minorDifference", "wins"],
  points: { win: 2, draw: 0, loss: 1 },
  rulesSchema,
  defaultRules: { bestOf: 3, pointsToWin: 11, winBy: 2 },
  describeRules: (rules) =>
    `${rules.bestOf === 1 ? "Single game" : `Best of ${rules.bestOf}`}, games to ${rules.pointsToWin}${rules.winBy === 2 ? ", win by two" : ""}`,
  duel,
};
