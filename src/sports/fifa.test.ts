import { describe, expect, it } from "vitest";
import { fifa, type FifaScore } from "./fifa";

const engine = fifa.duel!;
const rules = fifa.defaultRules;
const score = (
  a: number,
  b: number,
  rest: Partial<FifaScore> = {},
): FifaScore => ({ goals: { a, b }, extra: null, pens: null, ...rest });
const league = { mustDecide: false };
const knockout = { mustDecide: true };

describe("FIFA", () => {
  it("gives the win to whoever has more goals", () => {
    expect(engine.evaluate(score(2, 1), rules, league)).toEqual({
      ok: true,
      outcome: "a",
    });
    expect(engine.evaluate(score(0, 3), rules, knockout)).toEqual({
      ok: true,
      outcome: "b",
    });
  });

  it("allows a draw in a group but not in a knockout", () => {
    expect(engine.evaluate(score(1, 1), rules, league)).toEqual({
      ok: true,
      outcome: "draw",
    });
    expect(engine.evaluate(score(1, 1), rules, knockout).ok).toBe(false);
  });

  it("decides a level knockout match on penalties", () => {
    const level = score(2, 2, { pens: { a: 3, b: 4 } });
    expect(engine.evaluate(level, rules, knockout)).toEqual({
      ok: true,
      outcome: "b",
    });
    expect(engine.summary(level, rules)).toEqual({
      a: "2",
      b: "2",
      detail: "3-4 on penalties",
    });
  });

  it("rejects a shootout that ends level or was not needed", () => {
    expect(
      engine.evaluate(score(1, 1, { pens: { a: 4, b: 4 } }), rules, knockout)
        .ok,
    ).toBe(false);
    expect(
      engine.impossible(score(2, 1, { pens: { a: 4, b: 3 } }), rules),
    ).toMatch(/level/);
  });

  it("asks for extra time first when the competition uses it", () => {
    const withExtra = { ...rules, extraTime: true };
    const verdict = engine.evaluate(
      score(1, 1, { pens: { a: 4, b: 3 } }),
      withExtra,
      knockout,
    );
    expect(verdict).toMatchObject({
      ok: false,
      problems: [expect.stringMatching(/extra time/)],
    });
    expect(
      engine.evaluate(
        score(1, 1, { extra: { a: 1, b: 0 } }),
        withExtra,
        knockout,
      ),
    ).toEqual({ ok: true, outcome: "a" });
  });

  it("counts extra-time goals but not penalties in the goal tally", () => {
    const tally = engine.tally(
      score(1, 1, { extra: { a: 1, b: 1 }, pens: { a: 5, b: 4 } }),
      rules,
    );
    expect(tally.a.scored).toBe(2);
    expect(tally.b.scored).toBe(2);
  });

  it("rejects negative and fractional goals", () => {
    expect(engine.scoreSchema.safeParse(score(-1, 0)).success).toBe(false);
    expect(engine.scoreSchema.safeParse(score(1.5, 0)).success).toBe(false);
  });
});
