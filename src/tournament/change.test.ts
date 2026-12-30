import { describe, expect, it } from "vitest";
import { sports, type Format, type Sport } from "@/sports";
import { addGroup, dropGroup, joinMatches, leaveMatches } from "./change";
import { drawCompetition } from "./draw";
import { reconcile } from "./reconcile";
import {
  defaultStructure,
  hasProgress,
  type CompetitionData,
  type EntryData,
  type MatchData,
  type Structure,
} from "./types";

const FIELD_SPORTS = ["nfs", "darts"];

class Cup {
  readonly config: CompetitionData;
  entries: EntryData[];
  matches: MatchData[];

  constructor(
    sport: Sport,
    format: Format,
    count: number,
    structure: Partial<Structure> = {},
  ) {
    const { defaultRules, points, tiebreakers } = sports[sport];
    this.config = {
      sport,
      format,
      rules: defaultRules,
      structure: {
        ...defaultStructure(points, [...tiebreakers]),
        ...structure,
      },
      tieDecisions: {},
    };
    this.entries = Array.from({ length: count }, (_, i) => ({
      id: `p${i + 1}`,
      seed: i + 1,
      group: null,
    }));
    const { matches, groups } = drawCompetition(this.config, this.entries);
    for (const [group, ids] of groups)
      for (const entry of this.entries)
        if (ids.includes(entry.id)) entry.group = group;
    this.matches = matches;
    this.settle();
  }

  settle() {
    const result = reconcile(this.config, this.entries, this.matches);
    this.matches = result.matches;
    return result;
  }
  change(next: MatchData[] | string) {
    if (typeof next === "string") throw new Error(next);
    this.matches = next;
    const result = this.settle();
    const keys = this.matches.map((match) => match.key);
    expect(new Set(keys).size).toBe(keys.length);
    return result;
  }
  join(id: string, group: string | null = null) {
    const seed = this.entries.length + 1;
    this.entries.push({ id, seed, group });
    return this.change(
      joinMatches(this.config, this.entries, this.matches, id),
    );
  }
  leave(id: string) {
    const entries = this.entries.filter((entry) => entry.id !== id);
    const next = leaveMatches(this.config, entries, this.matches, id);
    if (typeof next !== "string") this.entries = entries;
    return this.change(next);
  }
  /** The first by name wins, so that no table has a tie. */
  win(key: string) {
    const match = this.matches.find((item) => item.key === key)!;
    const [a, b] = match.sides.map((side) => side.entryId!);
    const outcome = a! < b! ? "a" : "b";
    match.status = "completed";
    match.score = {
      goals: outcome === "a" ? { a: 1, b: 0 } : { a: 0, b: 1 },
      extra: null,
      pens: null,
      games: Array.from({ length: 3 }, () =>
        outcome === "a" ? { a: 11, b: 0 } : { a: 0, b: 11 },
      ),
    };
    match.result = { outcome, type: "played" };
    this.settle();
  }
  playAll() {
    for (let guard = 0; guard < 200; guard++) {
      const next = this.matches.find(
        (match) =>
          match.status === "scheduled" &&
          match.sides.length &&
          match.sides.every((side) => side.entryId),
      );
      if (!next) return;
      this.win(next.key);
    }
  }
  sides(key: string) {
    return this.matches
      .find((match) => match.key === key)!
      .sides.map((side) => side.entryId);
  }
  pairs(group: string) {
    return this.matches
      .filter((match) => match.group === group)
      .map((match) =>
        match.sides
          .map((side) => side.entryId)
          .toSorted()
          .join(),
      )
      .toSorted();
  }
  /** Who is in some match. */
  present() {
    return [
      ...new Set(
        this.matches.flatMap((match) =>
          [...match.sides, ...match.field].flatMap(
            (slot) => slot.entryId ?? [],
          ),
        ),
      ),
    ].toSorted();
  }
}

describe("One group more or less", () => {
  const groups = [["a", "b", "c"], ["d", "e", "f"], ["g"]];
  it("moves nobody when a group is added", () => {
    expect(addGroup(groups)).toEqual([...groups, []]);
  });
  it("takes only as many players as a drawn group needs", () => {
    expect(addGroup(groups, 2)).toEqual([
      ["a", "b"],
      ["d", "e"],
      ["g"],
      ["c", "f"],
    ]);
  });
  it("gives the players of a deleted group to the smallest others", () => {
    expect(dropGroup(groups, 0)).toEqual([
      ["d", "e", "f", "c"],
      ["g", "a", "b"],
    ]);
  });
});

describe("Entries after the draw", () => {
  it.each<[Sport, Format, number, Partial<Structure>, string | null]>([
    ["table-tennis", "groups_knockout", 8, { groupCount: 2 }, "B"],
    ["fifa", "groups_knockout", 12, { groupCount: 4 }, "C"],
    [
      "chess",
      "groups_knockout",
      18,
      { groupCount: 6, elimination: "double" },
      "F",
    ],
    ["fifa", "round_robin", 5, {}, "A"],
    ["table-tennis", "knockout", 8, {}, null],
    ["fifa", "knockout", 5, {}, null],
    ["chess", "knockout", 6, { elimination: "double" }, null],
    ["chess", "swiss", 7, { swissRounds: 3 }, null],
    ["chess", "swiss", 8, { swissRounds: 3 }, null],
    ["nfs", "rounds", 7, { heatSize: 4 }, null],
    ["nfs", "rounds", 8, { heatSize: 4 }, null],
    ["darts", "rounds", 6, {}, null],
  ])(
    "come and go in %s %s with %i",
    (sport, format, count, structure, group) => {
      const cup = new Cup(sport, format, count, structure);
      const everyone = () => cup.entries.map((entry) => entry.id).toSorted();
      const inPlay = () => {
        expect(cup.present()).toEqual(everyone());
      };
      // Swiss is paired by reconcile() as soon as there is a list of matches.
      cup.settle();
      inPlay();
      cup.join("new", group);
      inPlay();
      cup.join("newer", group);
      inPlay();
      cup.leave("p2");
      inPlay();
      cup.leave("new");
      inPlay();
      if (!FIELD_SPORTS.includes(sport)) {
        cup.playAll();
        expect(cup.matches.every((match) => match.status === "completed")).toBe(
          true,
        );
      }
    },
  );

  it("keeps every group score and adds only the missing matches", () => {
    const cup = new Cup("fifa", "groups_knockout", 8, { groupCount: 2 });
    cup.win("GA-R1-M1");
    const scores = () => cup.matches.filter(hasProgress);
    const [before, other] = [scores(), cup.pairs("B")];
    cup.join("new", "A");
    expect(scores()).toEqual(before);
    expect(cup.pairs("B")).toEqual(other);
    expect(cup.pairs("A")).toHaveLength(10);
    const [gone] = cup.sides("GA-R1-M1");
    cup.leave(gone!);
    expect(scores()).toEqual([]);
    expect(cup.pairs("A")).toHaveLength(6);
  });

  it("clears the knockout when a group is open again", () => {
    const cup = new Cup("fifa", "groups_knockout", 8, { groupCount: 2 });
    cup.playAll();
    const { discards } = cup.join("new", "A");
    expect(discards).toContain("KO-R1-M1");
  });

  it("gives a newcomer the bye of the weakest player", () => {
    const cup = new Cup("fifa", "knockout", 6);
    // 1 and 2 have a bye.
    const others = ["KO-R1-M2", "KO-R1-M4"].map((key) => cup.sides(key));
    cup.join("new");
    expect(cup.sides("KO-R1-M3").toSorted()).toEqual(["new", "p2"]);
    expect(["KO-R1-M2", "KO-R1-M4"].map((key) => cup.sides(key))).toEqual(
      others,
    );
  });

  it("grows a full bracket without changing who meets", () => {
    const cup = new Cup("fifa", "knockout", 4, { thirdPlace: false });
    expect(cup.sides("KO-R1-M1")).toEqual(["p1", "p4"]);
    cup.join("new");
    // 4 has to beat the newcomer first. 2 still meets 3.
    expect(cup.sides("KO-R1-M2")).toEqual(["p4", "new"]);
    expect(cup.sides("KO-R2-M1")).toEqual(["p1", null]);
    expect(cup.sides("KO-R2-M2")).toEqual(["p2", "p3"]);
    cup.leave("new");
    expect(cup.sides("KO-R1-M1")).toEqual(["p1", "p4"]);
    expect(cup.sides("KO-R1-M2")).toEqual(["p2", "p3"]);
  });

  it("keeps the results of a bracket under way", () => {
    const cup = new Cup("fifa", "knockout", 7);
    cup.win("KO-R1-M2");
    // 1 has the bye.
    cup.join("new");
    expect(cup.sides("KO-R1-M1")).toEqual(["p1", "new"]);
    expect(cup.matches.filter(hasProgress).map((m) => m.key)).toEqual([
      "KO-R1-M2",
    ]);
    expect(() => cup.join("late")).toThrow(/cannot grow/);
    cup.entries.pop();
    // Their opponent goes through.
    cup.leave("new");
    expect(cup.sides("KO-R2-M1")[0]).toBe("p1");
    expect(() => cup.leave(cup.sides("KO-R1-M2")[0]!)).toThrow(/walkover/);
    expect(() => cup.leave("p1")).toThrow(/bye/);
  });

  it("lets a player without a game join a Swiss that has begun", () => {
    const cup = new Cup("chess", "swiss", 5, { swissRounds: 2 });
    cup.win("SW-R1-M1");
    cup.join("new");
    const bye = cup.matches.find((match) => match.key === "SW-R1-M3")!;
    expect(bye.sides.map((side) => side.entryId)).toContain("new");
    expect(bye.status).toBe("scheduled");
    cup.join("later");
    cup.playAll();
    const second = cup.matches.filter((match) => match.round === 2);
    expect(second.some((m) => m.sides.some((s) => s.entryId === "later"))).toBe(
      true,
    );
    expect(() => cup.join("last")).toThrow(/last round/);
  });

  it("opens a finished heat for a newcomer", () => {
    const cup = new Cup("darts", "rounds", 4);
    const heat = cup.matches[0]!;
    heat.field.forEach((slot) => (slot.version = 1));
    heat.status = "completed";
    heat.result = { outcome: null, type: "played" };
    cup.change(
      joinMatches(
        cup.config,
        [...cup.entries, { id: "new", seed: 5, group: null }],
        [heat],
        "new",
      ),
    );
    expect(cup.matches[0]!.status).toBe("live");
    expect(cup.matches[0]!.field).toHaveLength(5);
  });
});
