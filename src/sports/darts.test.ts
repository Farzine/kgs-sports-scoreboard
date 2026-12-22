import { describe, expect, it } from "vitest";
import {
  addVisit,
  darts,
  playX01,
  removeVisit,
  type DartsRules,
} from "./darts";

const field = darts.field!;
const duel = darts.duel!;
const points = darts.defaultRules;
const x01: DartsRules = { ...points, scoring: "x01", start: 301, turns: 10 };
const entry = (turns: number[], absent = false) => ({ turns, absent });

describe("301 and 501", () => {
  it("counts down to exactly zero", () => {
    expect(playX01([180, 100, 21], x01)).toMatchObject({
      remaining: 0,
      finished: true,
      visits: 3,
    });
  });

  it("ignores a turn that goes below zero", () => {
    expect(playX01([180, 100, 60], x01)).toMatchObject({
      remaining: 21,
      finished: false,
      busts: [2],
    });
  });

  it("treats leaving one as a bust when a double is needed", () => {
    const double = { ...x01, doubleOut: true };
    expect(playX01([180, 100, 20], double).busts).toEqual([2]);
    expect(playX01([180, 100, 20], x01).remaining).toBe(1);
  });

  it("does not allow a finish that needs more than three darts", () => {
    const double = { ...x01, doubleOut: true };
    // 159 left has no three-dart finish on a double.
    expect(playX01([142, 159], double).finished).toBe(false);
    expect(playX01([141, 160], double).finished).toBe(true);
  });
});

describe("Darts rounds", () => {
  it("does not count a bust as the best turn", () => {
    const rules = { ...x01, turns: 3, countback: true };
    const bust = field.summary(entry([100, 100, 140]), rules);
    const none = field.summary(entry([100, 100, 0]), rules);
    expect([bust.primary, none.primary]).toEqual(["101", "101"]);
    const keys = field.keys(
      [
        {
          entries: [
            { entryId: "bust", data: entry([100, 100, 140]) },
            { entryId: "none", data: entry([100, 100, 0]) },
          ],
        },
      ],
      rules,
    );
    expect(keys.get("bust")!.key).toEqual(keys.get("none")!.key);
  });

  it("adds up turns, highest first", () => {
    const keys = field.keys(
      [
        {
          entries: [
            { entryId: "low", data: entry([5, 5, 5]) },
            { entryId: "high", data: entry([20, 5, 5]) },
            { entryId: "away", data: entry([], true) },
          ],
        },
      ],
      points,
    );
    const order = [...keys].sort(([, x], [, y]) => {
      const at = x.key.findIndex((value, i) => value !== y.key[i]);
      return at === -1 ? 0 : x.key[at]! - y.key[at]!;
    });
    expect(order.map(([id]) => id)).toEqual(["high", "low", "away"]);
    expect(keys.get("away")).toMatchObject({ valid: false, absent: true });
  });

  it("ranks finishers by turns used, then the rest by what is left", () => {
    const keys = field.keys(
      [
        {
          entries: [
            { entryId: "slow", data: entry([100, 100, 60, 41]) },
            { entryId: "fast", data: entry([180, 100, 21]) },
            { entryId: "close", data: entry([180, 100, 19]) },
          ],
        },
      ],
      x01,
    );
    expect(keys.get("fast")!.key[1]).toBeLessThan(keys.get("slow")!.key[1]!);
    expect(keys.get("close")!.key[0]).toBe(1);
    expect(keys.get("close")!.primary).toBe("2");
  });

  it("does not count a missing score as zero", () => {
    expect(field.incomplete(entry([]), points)).toBe("has no score");
    expect(field.incomplete(entry([1, 2]), points)).toMatch(/2 of 3/);
    expect(field.incomplete(entry([0, 0, 0]), points)).toBeNull();
    expect(field.incomplete(entry([], true), points)).toBeNull();
  });

  it("rejects totals three darts cannot make in 301 and 501 only", () => {
    expect(field.impossible(entry([179]), x01)).toMatch(/not a possible/);
    expect(field.impossible(entry([250]), points)).toBeNull();
  });

  it("rejects a turn after finishing", () => {
    expect(field.impossible(entry([180, 100, 21, 5]), x01)).toMatch(
      /already finished/,
    );
  });
});

describe("Darts legs", () => {
  const legs: DartsRules = { ...x01, bestOfLegs: 3 };
  const win = [180, 100, 21];
  const lose = [60, 60];

  it("needs two legs in a best of three", () => {
    const one = { legs: [{ a: win, b: lose }] };
    expect(duel.evaluate(one, legs, { mustDecide: true }).ok).toBe(false);
    const two = { legs: [...one.legs, { a: win, b: lose }] };
    expect(duel.evaluate(two, legs, { mustDecide: true })).toEqual({
      ok: true,
      outcome: "a",
    });
  });

  it("opens the next leg and can take a turn back", () => {
    const next = addVisit({ legs: [{ a: win, b: lose }] }, "b", 45, legs);
    expect(next.legs[1]).toEqual({ a: [], b: [45] });
    expect(removeVisit(next, "b").legs).toHaveLength(1);
  });

  it("notices when one player is two turns ahead", () => {
    expect(duel.impossible({ legs: [{ a: [20, 20], b: [] }] }, legs)).toMatch(
      /take turns/,
    );
  });
});
