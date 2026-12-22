import { describe, expect, it } from "vitest";
import {
  addPoint,
  gameWinner,
  isDeuce,
  removePoint,
  tableTennis,
  type TableTennisScore,
} from "./table-tennis";

const engine = tableTennis.duel!;
const rules = tableTennis.defaultRules;
const games = (...list: [number, number][]): TableTennisScore => ({
  games: list.map(([a, b]) => ({ a, b })),
});
const verdict = (score: TableTennisScore) =>
  engine.evaluate(score, rules, { mustDecide: true });

describe("Table tennis", () => {
  it.each([
    [11, 9, "a"],
    [9, 11, "b"],
    [11, 10, null],
    [12, 10, "a"],
    [15, 17, "b"],
    [10, 10, null],
    [10, 3, null],
  ] as const)("game at %i-%i is won by %s", (a, b, winner) => {
    expect(gameWinner({ a, b }, rules)).toBe(winner);
  });

  it.each([
    [12, 5],
    [13, 10],
    [21, 3],
  ])("rejects %i-%i because the game was already over", (a, b) => {
    expect(engine.impossible(games([a, b]), rules)).toMatch(/not a possible/);
  });

  it("knows deuce", () => {
    expect(isDeuce({ a: 10, b: 10 }, rules)).toBe(true);
    expect(isDeuce({ a: 12, b: 12 }, rules)).toBe(true);
    expect(isDeuce({ a: 9, b: 9 }, rules)).toBe(false);
  });

  it("supports games won by a single point", () => {
    const single = { ...rules, winBy: 1 as const };
    expect(gameWinner({ a: 11, b: 10 }, single)).toBe("a");
    expect(engine.impossible(games([12, 11]), single)).not.toBeNull();
    expect(engine.impossible(games([11, 11]), single)).not.toBeNull();
  });

  it("wins the match with two of three games", () => {
    expect(verdict(games([11, 8], [9, 11], [12, 10]))).toEqual({
      ok: true,
      outcome: "a",
    });
    expect(verdict(games([11, 8], [9, 11])).ok).toBe(false);
  });

  it("rejects a game after the match was decided", () => {
    expect(verdict(games([11, 8], [11, 3], [11, 2]))).toMatchObject({
      ok: false,
      problems: [expect.stringMatching(/after the match was decided/)],
    });
  });

  it("rejects an unfinished game followed by another", () => {
    expect(engine.impossible(games([5, 3], [11, 2]), rules)).toMatch(
      /not finished/,
    );
  });

  it("opens the next game by itself and stops when the match is won", () => {
    let score = games([11, 8]);
    score = addPoint(score, "b", rules);
    expect(score.games).toEqual([
      { a: 11, b: 8 },
      { a: 0, b: 1 },
    ]);
    const over = games([11, 8], [11, 8]);
    expect(addPoint(over, "a", rules)).toBe(over);
  });

  it("takes back a point, including the one that ended a game", () => {
    expect(removePoint(games([11, 8]), "a")).toEqual(games([10, 8]));
    expect(removePoint(games([11, 8], [0, 1]), "b")).toEqual(games([11, 8]));
    expect(removePoint(games([11, 8], [0, 1]), "a")).toEqual(
      games([11, 8], [0, 1]),
    );
  });

  it("counts finished games and all points", () => {
    expect(engine.tally(games([11, 8], [4, 11], [3, 2]), rules)).toEqual({
      a: { scored: 1, minor: 18 },
      b: { scored: 1, minor: 21 },
    });
  });

  it("shows the current game separately", () => {
    expect(engine.summary(games([11, 8], [10, 10]), rules)).toEqual({
      a: "1",
      b: "0",
      detail: "11-8",
      current: { label: "Deuce", a: "10", b: "10" },
    });
  });
});
