import { describe, expect, it } from "vitest";
import { compareKeys } from "./compare";
import { formatTime, nfs, parseTime, type NfsRules, type NfsRun } from "./nfs";

const field = nfs.field!;
const duel = nfs.duel!;
const rules = nfs.defaultRules;
const run = (timeMs: number | null, rest: Partial<NfsRun> = {}): NfsRun => ({
  status: timeMs === null ? "dnf" : "finished",
  timeMs,
  penaltyMs: 0,
  bestLapMs: null,
  vehicle: "",
  ...rest,
});
const rank = (heats: Record<string, NfsRun>[], config: NfsRules = rules) =>
  [
    ...field.keys(
      heats.map((heat) => ({
        entries: Object.entries(heat).map(([entryId, data]) => ({
          entryId,
          data,
        })),
      })),
      config,
    ),
  ]
    .sort(([, x], [, y]) => compareKeys(x.key, y.key))
    .map(([id]) => id);

describe("Race times", () => {
  it.each([
    ["1:42.310", 102_310],
    ["1:42.3", 102_300],
    ["42.05", 42_050],
    ["2:05", 125_000],
    ["95", 95_000],
  ])("reads %s", (text, value) => expect(parseTime(text)).toBe(value));

  it.each(["", "abc", "1:75.000", "1:2:3", "-5"])("rejects %j", (text) =>
    expect(parseTime(text)).toBeNull(),
  );

  it("writes what it reads", () => {
    expect(formatTime(102_310)).toBe("1:42.310");
    expect(formatTime(42_050)).toBe("42.050");
    expect(formatTime(125_000)).toBe("2:05.000");
  });
});

describe("NFS heats", () => {
  it("ranks the lowest time first, penalties included", () => {
    expect(
      rank([
        {
          clean: run(100_000),
          penalised: run(98_000, { penaltyMs: 5_000 }),
          slow: run(101_000),
        },
      ]),
    ).toEqual(["clean", "slow", "penalised"]);
  });

  it("puts DNF, DNS and DSQ below every valid time, in that order", () => {
    expect(
      rank([
        {
          dsq: run(90_000, { status: "dsq" }),
          dns: run(null, { status: "dns" }),
          dnf: run(null, { bestLapMs: 1 }),
          last: run(900_000),
        },
      ]),
    ).toEqual(["last", "dnf", "dns", "dsq"]);
  });

  it("breaks equal times by best lap", () => {
    expect(
      rank([
        {
          x: run(100_000, { bestLapMs: 33_000 }),
          y: run(100_000, { bestLapMs: 32_000 }),
        },
      ]),
    ).toEqual(["y", "x"]);
  });

  it("ignores the lap of a disqualified run", () => {
    expect(
      rank([
        {
          x: run(100_000, { bestLapMs: 34_000 }),
          y: run(100_000, { bestLapMs: 33_000 }),
        },
        {
          x: run(100_000, { bestLapMs: 30_000, status: "dsq" }),
          y: run(105_000),
        },
      ]),
    ).toEqual(["y", "x"]);
  });

  it("uses the fastest run or the sum of runs", () => {
    const heats = [
      { x: run(90_000), y: run(95_000) },
      { x: run(120_000), y: run(96_000) },
    ];
    expect(rank(heats)).toEqual(["x", "y"]);
    expect(rank(heats, { ...rules, aggregate: "total" })).toEqual(["y", "x"]);
  });

  it("ranks a missed run below complete sets when runs are added", () => {
    const heats = [
      { x: run(90_000), y: run(195_000) },
      { x: run(null), y: run(196_000) },
    ];
    expect(rank(heats, { ...rules, aggregate: "total" })).toEqual(["y", "x"]);
  });

  it("awards points for each heat and none without a time", () => {
    const keys = field.keys(
      [
        {
          entries: [
            { entryId: "x", data: run(90_000) },
            { entryId: "y", data: run(90_000) },
            { entryId: "z", data: run(91_000) },
            { entryId: "out", data: run(80_000, { status: "dsq" }) },
          ],
        },
      ],
      { ...rules, ranking: "points" },
    );
    expect(keys.get("x")!.primary).toBe("10 pts");
    expect(keys.get("y")!.primary).toBe("10 pts");
    // Two cars share first place, so the next one is third.
    expect(keys.get("z")!.primary).toBe("6 pts");
    expect(keys.get("out")!.primary).toBe("0 pts");
  });

  it("does not close without a result or with an impossible one", () => {
    expect(field.incomplete(field.empty(rules), rules)).toBe("has no result");
    expect(field.impossible(run(60_000, { bestLapMs: 70_000 }), rules)).toMatch(
      /best lap/,
    );
    expect(field.impossible(run(null, { status: "finished" }), rules)).toMatch(
      /Enter a time/,
    );
  });
});

describe("NFS head to head", () => {
  const decide = (a: NfsRun, b: NfsRun) =>
    duel.evaluate({ a, b }, rules, { mustDecide: true });

  it("adds penalties before comparing", () => {
    expect(decide(run(98_000, { penaltyMs: 5_000 }), run(100_000))).toEqual({
      ok: true,
      outcome: "b",
    });
  });

  it("gives the win to the only finisher", () => {
    expect(decide(run(null), run(900_000))).toEqual({
      ok: true,
      outcome: "b",
    });
  });

  it("has no winner when nobody finishes or times are equal", () => {
    expect(decide(run(null), run(null)).ok).toBe(false);
    expect(decide(run(1_000), run(1_000)).ok).toBe(false);
  });
});
