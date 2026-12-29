import { describe, expect, it } from "vitest";
import type { CompetitionView, MatchView } from "@/server/views";
import { leader, placed, steps, stillIn } from "./progress";

const match = (more: Partial<MatchView>) =>
  ({
    key: "",
    stage: "knockout",
    round: 1,
    status: "completed",
    thirdPlace: false,
    field: [],
    ...more,
  }) as MatchView;
const competition = (more: Partial<CompetitionView>) =>
  ({
    format: "knockout",
    status: "live",
    matches: [],
    entries: ["a", "b", "c"].map((id) => ({ id, name: `Player ${id}` })),
    tables: [],
    rounds: [],
    placements: [],
    knockoutRounds: 0,
    structure: { swissRounds: 5, cut: { mode: "none" } },
    ...more,
  }) as unknown as CompetitionView;
const show = (item: CompetitionView) =>
  steps(item).map(({ name, state }) => `${name}: ${state}`);

const sides = (...names: string[]) =>
  names.map((name) => ({ name, known: true })) as MatchView["sides"];
const cup = (semi: MatchView["status"]) =>
  competition({
    format: "groups_knockout",
    knockoutRounds: 2,
    matches: [
      match({ stage: "group" }),
      match({ round: 1, sides: sides("Ann", "Bob"), winner: "b" }),
      match({
        round: 1,
        status: semi,
        sides: sides("Cem", "Dee"),
        winner: semi === "completed" ? "a" : null,
      }),
      match({
        round: 2,
        status: "scheduled",
        winner: null,
        sides: semi === "completed" ? sides("Bob", "Cem") : [],
      }),
      match({ round: 2, status: "scheduled", thirdPlace: true }),
    ],
  });

describe("steps", () => {
  it("goes from the groups to the final", () => {
    expect(show(cup("live"))).toEqual([
      "Groups: done",
      "Semi-finals: now",
      "Final: next",
    ]);
  });

  it("has nothing left to do when the results are final", () => {
    expect(show({ ...cup("completed"), status: "completed" })).toEqual([
      "Groups: done",
      "Semi-finals: done",
      "Final: done",
    ]);
  });

  it("shows Swiss rounds that are not drawn yet", () => {
    const swiss = competition({
      format: "swiss",
      matches: [
        match({ stage: "swiss" }),
        match({ stage: "swiss", round: 2, status: "live" }),
      ],
    });
    expect(show(swiss).slice(0, 3)).toEqual([
      "Round 1: done",
      "Round 2: now",
      "Round 3: next",
    ]);
    expect(steps(swiss)).toHaveLength(5);
  });

  it("promises a final while ranked rounds go on", () => {
    const rounds = [{ round: 1, final: false }] as CompetitionView["rounds"];
    const item = competition({
      format: "rounds",
      rounds,
      matches: [match({ stage: "round", status: "live" })],
    });
    expect(show(item)).toEqual(["Round 1: now", "Final: next"]);
  });

  it("shows every round when groups lead to the final", () => {
    const item = competition({
      format: "rounds",
      rounds: [{ round: 1, final: false }] as CompetitionView["rounds"],
      structure: {
        cut: { mode: "groups", groups: [6, 4, 2], size: 4, through: 2 },
      } as CompetitionView["structure"],
      matches: [match({ stage: "round", status: "live" })],
    });
    expect(show(item)).toEqual([
      "Round 1: now",
      "Round 2: next",
      "Round 3: next",
      "Final: next",
    ]);
  });

  it("counts instead of listing many rounds", () => {
    const item = competition({
      format: "round_robin",
      matches: Array.from({ length: 9 }, (_, i) =>
        match({
          stage: "group",
          round: i + 1,
          status: i < 3 ? "completed" : "scheduled",
        }),
      ),
    });
    expect(show(item)).toEqual(["Round 4 of 9: now"]);
  });
});

describe("leader", () => {
  const table = (rows: object[]) =>
    competition({
      format: "round_robin",
      tables: [{ rows }] as unknown as CompetitionView["tables"],
    });
  it("is the first of the table once someone has played", () => {
    const rows = [
      { entryId: "b", rank: 1, played: 2, points: 6 },
      { entryId: "a", rank: 2, played: 2, points: 3 },
    ];
    expect(leader(table(rows))).toEqual({
      name: "Player b",
      value: "6 points",
    });
  });
  it("is nobody before the first match or on a tie", () => {
    expect(
      leader(table([{ entryId: "a", rank: 1, played: 0, points: 0 }])),
    ).toBeNull();
    const tied = { rank: 1, played: 1, points: 1 };
    expect(
      leader(
        table([
          { entryId: "a", ...tied },
          { entryId: "b", ...tied },
        ]),
      ),
    ).toBeNull();
  });
  it("is nobody in a knockout", () => {
    expect(leader(cup("live"))).toBeNull();
  });
});

describe("stillIn", () => {
  it("leaves out everyone who has lost", () => {
    expect(stillIn(cup("live"))).toEqual(["Bob", "Cem", "Dee"]);
    expect(stillIn(cup("completed"))).toEqual(["Bob", "Cem"]);
  });
  it("does not guess during the groups", () => {
    const item = cup("live");
    item.matches[0]!.status = "live";
    expect(stillIn(item)).toBeNull();
  });
});

describe("a double elimination", () => {
  const double = (final: Partial<MatchView>) =>
    competition({
      matches: [
        match({ key: "KO-U1-M1", sides: sides("Ann", "Bob"), winner: "a" }),
        match({ key: "KO-U1-M2", sides: sides("Cem", "Dee"), winner: "a" }),
        match({ key: "KO-L1-M1", sides: sides("Bob", "Dee"), winner: "b" }),
        match({ key: "KO-F1", status: "scheduled", ...final }),
      ],
    });

  it("has a step for each bracket and the final", () => {
    expect(show(double({}))).toEqual([
      "Upper bracket: done",
      "Lower bracket: done",
      "Final: now",
    ]);
  });

  it("keeps everyone in who has lost only once", () => {
    expect(stillIn(double({}))).toEqual(["Ann", "Cem", "Dee"]);
  });
});

it("placed finds everyone who shares a place", () => {
  const item = competition({
    placements: [
      { entryId: "a", place: 1 },
      { entryId: "b", place: 3 },
      { entryId: "c", place: 3 },
    ],
  });
  expect(placed(item, 3)).toEqual(["Player b", "Player c"]);
  expect(placed(item, 2)).toEqual([]);
});
