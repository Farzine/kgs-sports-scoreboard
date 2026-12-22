import { describe, expect, it } from "vitest";
import { chess, type ChessScore } from "./chess";

const engine = chess.duel!;
const rules = chess.defaultRules;
const game = (rest: Partial<ChessScore>): ChessScore => ({
  ...engine.empty(rules),
  ...rest,
});
const league = { mustDecide: false };
const knockout = { mustDecide: true };

describe("Chess", () => {
  it("maps colours to sides", () => {
    expect(
      engine.evaluate(game({ white: "a", result: "white" }), rules, league),
    ).toEqual({ ok: true, outcome: "a" });
    expect(
      engine.evaluate(game({ white: "b", result: "white" }), rules, league),
    ).toEqual({ ok: true, outcome: "b" });
    expect(
      engine.evaluate(game({ white: "b", result: "black" }), rules, league),
    ).toEqual({ ok: true, outcome: "a" });
  });

  it("splits the point for a draw", () => {
    const draw = game({ result: "draw" });
    expect(engine.evaluate(draw, rules, league)).toEqual({
      ok: true,
      outcome: "draw",
    });
    expect(engine.summary(draw, rules)).toMatchObject({ a: "½", b: "½" });
  });

  it("needs a tie-break winner after a knockout draw", () => {
    expect(engine.evaluate(game({ result: "draw" }), rules, knockout).ok).toBe(
      false,
    );
    expect(
      engine.evaluate(game({ result: "draw", tiebreak: "b" }), rules, knockout),
    ).toEqual({ ok: true, outcome: "b" });
  });

  it("rejects a tie-break for a game that has a winner", () => {
    expect(
      engine.evaluate(game({ result: "white", tiebreak: "b" }), rules, knockout)
        .ok,
    ).toBe(false);
  });

  it("allows abandoned games only when configured", () => {
    const abandoned = game({ result: "abandoned" });
    expect(engine.evaluate(abandoned, rules, league).ok).toBe(false);
    expect(
      engine.evaluate(abandoned, { ...rules, allowAbandoned: true }, league),
    ).toEqual({ ok: true, outcome: "none" });
  });

  it("is not final without a result", () => {
    expect(engine.evaluate(game({}), rules, league).ok).toBe(false);
  });

  it("accepts only https links to the game", () => {
    const link = (value: string) =>
      engine.scoreSchema.safeParse(game({ link: value })).success;
    expect(link("https://lichess.org/abcd1234")).toBe(true);
    expect(link("javascript:alert(1)")).toBe(false);
  });
});
