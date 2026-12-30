import { describe, expect, it } from "vitest";
import { sports, type Format, type Sport } from "@/sports";
import {
  arrangedGroups,
  assignGroups,
  buildKnockout,
  drawCompetition,
  drawProblem,
  fillPairs,
  groupOrder,
  groupSlots,
  nextGroups,
  roundRobin,
  seedSlots,
  suggestedGroups,
} from "./draw";
import { computeRound, cutSize, groupTables } from "./field";
import {
  knockoutRounds,
  matchLabel,
  numberedSource,
  roundLabel,
} from "./labels";
import { matchNumbers } from "./numbers";
import { computePlacements } from "./placements";
import { reconcile, settledTies } from "./reconcile";
import { computeStandings, openTies } from "./standings";
import {
  defaultStructure,
  structureSchema,
  winnerOf,
  type CompetitionData,
  type EntryData,
  type MatchData,
  type Source,
  type Structure,
} from "./types";

function competition(
  sport: Sport,
  format: Format,
  structure: Partial<Structure> = {},
  rules: object = {},
): CompetitionData {
  const sportModule = sports[sport];
  return {
    sport,
    format,
    rules: { ...sportModule.defaultRules, ...rules },
    structure: {
      ...defaultStructure(sportModule.points, [...sportModule.tiebreakers]),
      ...structure,
    },
    tieDecisions: {},
  };
}

const people = (count: number): EntryData[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    seed: i + 1,
    group: null,
  }));

/** A small tournament that can be played from a test. */
class Tournament {
  matches: MatchData[];
  entries: EntryData[];
  last!: ReturnType<typeof reconcile>;

  constructor(
    readonly config: CompetitionData,
    count: number,
  ) {
    this.entries = people(count);
    const drawn = drawCompetition(config, this.entries);
    for (const [group, ids] of drawn.groups)
      for (const id of ids)
        this.entries.find((entry) => entry.id === id)!.group = group;
    this.matches = drawn.matches;
    this.settle();
  }

  settle() {
    this.last = reconcile(this.config, this.entries, this.matches);
    this.matches = this.last.matches;
    const again = reconcile(this.config, this.entries, this.matches);
    expect([again.created, again.changed, again.removed]).toEqual([[], [], []]);
    return this.last;
  }

  get(key: string) {
    const match = this.matches.find((m) => m.key === key);
    if (!match) throw new Error(`No match ${key}`);
    return match;
  }

  sides(key: string) {
    return this.get(key).sides.map((side) => side.entryId);
  }

  /** FIFA score. The match is finalised and everything after it updated. */
  play(key: string, a: number, b: number) {
    const match = this.get(key);
    match.score = { goals: { a, b }, extra: null, pens: null };
    match.status = "completed";
    match.result = {
      type: "played",
      outcome: a === b ? "draw" : a > b ? "a" : "b",
    };
    return this.settle();
  }

  reopen(key: string) {
    const match = this.get(key);
    match.status = "live";
    match.result = null;
    return this.settle();
  }

  playField(key: string, scores: Record<string, number | null>) {
    const match = this.get(key);
    for (const slot of match.field) {
      const value = scores[slot.entryId];
      slot.data =
        value == null
          ? { turns: [], absent: true }
          : { turns: [value], absent: false };
      slot.version++;
    }
    match.status = "completed";
    match.result = { type: "played", outcome: null };
    return this.settle();
  }

  placements() {
    return computePlacements(this.config, this.entries, this.matches);
  }
}

describe("Round robin", () => {
  it.each([2, 3, 4, 5, 8, 9])("pairs everyone once with %i players", (n) => {
    const ids = people(n).map((p) => p.id);
    const rounds = roundRobin(ids);
    const met = rounds.flat().map((pair) => pair.toSorted().join("-"));
    expect(new Set(met).size).toBe((n * (n - 1)) / 2);
    expect(met).toHaveLength((n * (n - 1)) / 2);
    for (const pairs of rounds)
      expect(new Set(pairs.flat()).size).toBe(pairs.length * 2);
  });

  it("plays everyone twice with sides swapped", () => {
    const pairs = roundRobin(["x", "y", "z"], true)
      .flat()
      .map((pair) => pair.join("-"));
    expect(new Set(pairs).size).toBe(6);
  });
});

describe("Draw", () => {
  it("snakes seeds through the groups", () => {
    const groups = assignGroups(
      people(8).map((p) => p.id),
      4,
    );
    expect(groups.get("A")).toEqual(["p1", "p8"]);
    expect(groups.get("D")).toEqual(["p4", "p5"]);
  });

  it.each([2, 3, 5, 6, 7, 8, 11, 16, 17])(
    "gives byes to the best seeds with %i entries",
    (n) => {
      const slots = seedSlots(
        people(n).map((p): Source => ({ type: "entry", entryId: p.id })),
      );
      const byes = slots.filter((slot) => slot.type === "bye").length;
      expect(Math.log2(slots.length) % 1).toBe(0);
      expect(slots.length - byes).toBe(n);
      for (let i = 0; i < slots.length; i += 2) {
        const pair = [slots[i]!, slots[i + 1]!];
        expect(pair.filter((slot) => slot.type === "bye").length).toBeLessThan(
          2,
        );
        const bye = pair.some((slot) => slot.type === "bye");
        const player = pair.find((slot) => slot.type === "entry");
        if (bye && player?.type === "entry")
          expect(Number(player.entryId.slice(1))).toBeLessThanOrEqual(byes);
      }
    },
  );

  it("keeps the World Cup order for eight groups", () => {
    const slots = groupSlots(8, 2).map((slot) =>
      slot.type === "group" ? `${slot.place}${slot.group}` : "bye",
    );
    expect(slots.slice(0, 4)).toEqual(["1A", "2B", "1C", "2D"]);
    expect(slots.slice(8, 12)).toEqual(["1B", "2A", "1D", "2C"]);
  });

  it.each([
    [2, 2],
    [3, 2],
    [4, 2],
    [5, 2],
    [6, 2],
    [8, 2],
    [2, 4],
    [4, 4],
    [3, 3],
    [6, 1],
  ])("keeps group mates apart in round one: %i groups, %i through", (g, q) => {
    const slots = groupSlots(g, q);
    const names = slots
      .filter((slot) => slot.type === "group")
      .map((slot) =>
        slot.type === "group" ? `${slot.group}${slot.place}` : "",
      );
    expect(new Set(names).size).toBe(g * q);
    for (let i = 0; i < slots.length; i += 2) {
      const [x, y] = [slots[i]!, slots[i + 1]!];
      if (x.type === "group" && y.type === "group")
        expect(x.group).not.toBe(y.group);
    }
  });

  it.each(Array.from({ length: 15 }, (_, index) => index + 2))(
    "lets the best two of a group meet again only in the final: %i groups",
    (groups) => {
      const slots = groupSlots(groups, 2);
      const half = (from: number) =>
        slots
          .slice(from, from + slots.length / 2)
          .flatMap((slot) => (slot.type === "group" ? [slot.group] : []));
      for (const mates of [half(0), half(slots.length / 2)])
        expect(new Set(mates).size).toBe(mates.length);
    },
  );

  it("limits Swiss rounds to what can be paired without repeats", () => {
    const swiss = (swissRounds: number) =>
      competition("chess", "swiss", { swissRounds });
    expect(drawProblem(swiss(3), people(6))).toBeNull();
    expect(drawProblem(swiss(4), people(6))).toMatch(/round robin/);
  });

  it("explains why a draw is impossible", () => {
    const groups = competition("fifa", "groups_knockout");
    expect(drawProblem(groups, people(1))).toMatch(/at least two/);
    expect(drawProblem(groups, people(7))).toMatch(/not enough for 4 groups/);
    expect(drawProblem(groups, people(8))).toBeNull();
    expect(
      drawProblem(
        {
          ...groups,
          structure: { ...groups.structure, qualifiersPerGroup: 3 },
        },
        people(8),
      ),
    ).toMatch(/3 go through/);
  });

  it("refuses groups that were filled unevenly by hand", () => {
    const groups = competition("fifa", "groups_knockout");
    const uneven = people(8).map((entry, index) => ({
      ...entry,
      group: index % 2 ? "A" : "B",
    }));
    expect(drawProblem(groups, uneven)).toMatch(/Group C needs at least two/);
    expect(
      drawProblem(
        groups,
        uneven.map((entry) => ({ ...entry, group: null })),
      ),
    ).toBeNull();
  });
});

describe("Knockout progression", () => {
  const cup = (n = 4, structure: Partial<Structure> = {}) =>
    new Tournament(competition("fifa", "knockout", structure), n);

  it("moves winners to the final and losers to the third-place match", () => {
    const t = cup();
    t.play("KO-R1-M1", 2, 0); // p1 beats p4
    t.play("KO-R1-M2", 0, 1); // p3 beats p2
    expect(t.sides("KO-R2-M1")).toEqual(["p1", "p3"]);
    expect(t.sides("KO-3RD")).toEqual(["p4", "p2"]);
  });

  it("gives podium places once every match is finished", () => {
    const t = cup();
    t.play("KO-R1-M1", 2, 0);
    t.play("KO-R1-M2", 0, 1);
    t.play("KO-R2-M1", 0, 3);
    expect(t.placements().complete).toBe(false);
    t.play("KO-3RD", 1, 0);
    expect(t.placements()).toEqual({
      complete: true,
      placements: [
        { entryId: "p3", place: 1 },
        { entryId: "p1", place: 2 },
        { entryId: "p4", place: 3 },
        { entryId: "p2", place: 4 },
      ],
    });
  });

  it("shares third place when there is no third-place match", () => {
    const t = cup(4, { thirdPlace: false });
    t.play("KO-R1-M1", 1, 0);
    t.play("KO-R1-M2", 1, 0);
    t.play("KO-R2-M1", 1, 0);
    const third = t.placements().placements.filter((p) => p.place === 3);
    expect(third).toHaveLength(2);
  });

  it("sends byes through without a match", () => {
    const t = cup(3);
    const bye = t.matches.find((match) => match.result?.type === "bye")!;
    expect(winnerOf(bye)).toBe("p1");
    expect(t.get("KO-R2-M1").sides[0]!.entryId).toBe("p1");
    t.play("KO-R1-M2", 1, 0);
    // The only losing semi-finalist takes third place unopposed.
    expect(t.get("KO-3RD").result?.type).toBe("bye");
    expect(winnerOf(t.get("KO-3RD"))).toBe("p3");
  });

  it.each([2, 3, 5, 6, 7, 9, 12, 16])("crowns a champion from %i", (n) => {
    const t = cup(n);
    for (let guard = 0; guard < 40; guard++) {
      const next = t.matches.find(
        (match) =>
          match.status === "scheduled" &&
          match.sides.every((side) => side.entryId),
      );
      if (!next) break;
      t.play(next.key, 1, 0);
    }
    const { complete, placements } = t.placements();
    expect(complete).toBe(true);
    expect(placements).toHaveLength(n);
    expect(placements.filter((p) => p.place === 1)).toHaveLength(1);
  });

  it("changes nothing downstream when a correction keeps the winner", () => {
    const t = cup();
    t.play("KO-R1-M1", 2, 0);
    t.play("KO-R1-M2", 0, 1);
    t.play("KO-R2-M1", 1, 0);
    const result = t.play("KO-R1-M1", 5, 0);
    expect(result.discards).toEqual([]);
    expect(t.get("KO-R2-M1").status).toBe("completed");
  });

  it("repairs every later round when a correction changes the winner", () => {
    const t = cup(8);
    ["M1", "M2", "M3", "M4"].forEach((m) => t.play(`KO-R1-${m}`, 1, 0));
    ["M1", "M2"].forEach((m) => t.play(`KO-R2-${m}`, 1, 0));
    t.play("KO-R3-M1", 1, 0);
    expect(winnerOf(t.get("KO-R3-M1"))).toBe("p1");

    const result = t.play("KO-R1-M1", 0, 1);
    expect(result.discards.toSorted()).toEqual(["KO-R2-M1", "KO-R3-M1"]);
    expect(t.sides("KO-R2-M1")[0]).toBe("p8");
    expect(t.get("KO-R2-M1").score).toBeNull();
    expect(t.sides("KO-R3-M1")[0]).toBeNull();
    // The other half of the bracket is untouched.
    expect(t.get("KO-R2-M2").status).toBe("completed");
  });

  it("empties later slots when a match is reopened", () => {
    const t = cup();
    t.play("KO-R1-M1", 1, 0);
    const result = t.reopen("KO-R1-M1");
    expect(result.discards).toEqual([]);
    expect(t.sides("KO-R2-M1")).toEqual([null, null]);
  });

  it("does not finish a match by itself when the same result is sent twice", () => {
    const t = cup();
    t.play("KO-R1-M1", 1, 0);
    const again = t.play("KO-R1-M1", 1, 0);
    expect(again.changed).toEqual([]);
  });
});

describe("Groups and knockout", () => {
  const config = competition("fifa", "groups_knockout", {
    groupCount: 2,
    qualifiersPerGroup: 2,
  });

  function playGroups(t: Tournament) {
    // The better seed always wins, by more goals the bigger the gap.
    for (const match of t.matches.filter((m) => m.stage === "group")) {
      const [a, b] = t.sides(match.key).map((id) => Number(id!.slice(1)));
      t.play(match.key, a! < b! ? b! - a! : 0, a! < b! ? 0 : a! - b!);
    }
  }

  it("fills a knockout place only when its whole group is finished", () => {
    const t = new Tournament(config, 8);
    const groupA = t.matches.filter((match) => match.group === "A");
    groupA.slice(0, -1).forEach((match) => t.play(match.key, 1, 0));
    expect(t.sides("KO-R1-M1")).toEqual([null, null]);
  });

  it("seeds 1A v 2B and 1B v 2A", () => {
    const t = new Tournament(config, 8);
    playGroups(t);
    expect(t.sides("KO-R1-M1")).toEqual(["p1", "p3"]);
    expect(t.sides("KO-R1-M2")).toEqual(["p2", "p4"]);
  });

  it("repairs the knockout when a group result is corrected", () => {
    const t = new Tournament(config, 8);
    playGroups(t);
    t.play("KO-R1-M1", 1, 0);
    // p1 now loses every group match.
    let discards: string[] = [];
    for (const match of t.matches.filter((m) => m.group === "A")) {
      const at = t.sides(match.key).indexOf("p1");
      if (at !== -1) {
        const result = t.play(match.key, at ? 9 : 0, at ? 0 : 9);
        discards = [...discards, ...result.discards];
      }
    }
    expect(discards).toEqual(["KO-R1-M1"]);
    expect(t.sides("KO-R1-M1")[0]).not.toBe("p1");
  });

  it("stops at a complete tie until an organiser decides", () => {
    const t = new Tournament(config, 8);
    t.matches
      .filter((match) => match.group === "A")
      .forEach((match) => t.play(match.key, 0, 0));
    expect(t.last.ties).toEqual([
      expect.objectContaining({ key: "group:A", label: "Group A" }),
    ]);
    expect(t.sides("KO-R1-M1")[0]).toBeNull();

    const [tie] = t.last.ties;
    t.config.tieDecisions["group:A"] = [tie!.entryIds.toReversed()];
    t.settle();
    expect(t.last.ties).toEqual([]);
    expect(t.sides("KO-R1-M1")[0]).toBe(tie!.entryIds.at(-1));
    delete t.config.tieDecisions["group:A"];
  });
});

describe("Standings", () => {
  const league = (structure: Partial<Structure> = {}) =>
    new Tournament(competition("fifa", "round_robin", structure), 4);
  const table = (t: Tournament) =>
    computeStandings(
      t.config,
      t.entries.map((entry) => entry.id),
      t.matches,
      "group:A",
    );
  function result(t: Tournament, a: string, b: string, x: number, y: number) {
    const match = t.matches.find((m) => {
      const ids = m.sides.map((side) => side.entryId);
      return ids.includes(a) && ids.includes(b);
    })!;
    if (match.sides[0]!.entryId === a) t.play(match.key, x, y);
    else t.play(match.key, y, x);
  }

  it("counts results, goals and points", () => {
    const t = league();
    result(t, "p1", "p2", 3, 1);
    result(t, "p1", "p3", 2, 2);
    expect(table(t)[0]).toMatchObject({
      entryId: "p1",
      played: 2,
      won: 1,
      drawn: 1,
      lost: 0,
      scored: 5,
      conceded: 3,
      points: 4,
    });
  });

  it("ignores matches that are still being played", () => {
    const t = league();
    const match = t.matches[0]!;
    match.status = "live";
    match.score = { goals: { a: 5, b: 0 }, extra: null, pens: null };
    expect(table(t).every((row) => row.played === 0)).toBe(true);
  });

  it("applies tie-breaks in the configured order", () => {
    const play = (tiebreakers: Structure["tiebreakers"]) => {
      const t = league({ tiebreakers });
      result(t, "p1", "p2", 1, 0); // p1 beat p2
      result(t, "p1", "p3", 0, 1);
      result(t, "p2", "p3", 5, 0);
      result(t, "p1", "p4", 1, 0);
      result(t, "p2", "p4", 1, 0);
      result(t, "p3", "p4", 0, 3);
      return table(t).map((row) => row.entryId);
    };
    expect(play(["difference"]).slice(0, 2)).toEqual(["p2", "p1"]);
    expect(play(["headToHead"]).slice(0, 2)).toEqual(["p1", "p2"]);
  });

  it("compares the direct results again among those they leave level", () => {
    const t = new Tournament(
      competition("fifa", "round_robin", {
        tiebreakers: ["headToHead", "difference"],
      }),
      6,
    );
    const beaten = {
      p1: ["p2", "p3", "p6"],
      p2: ["p3", "p4", "p6"],
      p3: ["p4", "p5", "p6"],
      p4: ["p1", "p5", "p6"],
      p5: ["p1", "p2"],
      p6: ["p5"],
    };
    // Four players have three wins. p2 has by far the best difference.
    for (const [winner, losers] of Object.entries(beaten))
      for (const loser of losers)
        result(t, winner, loser, winner === "p2" ? 9 : 1, 0);
    const order = table(t).map((row) => row.entryId);
    expect(order).toEqual(["p1", "p2", "p3", "p4", "p5", "p6"]);
  });

  it("uses a decision only for the players it was made for", () => {
    const t = league({ tiebreakers: [] });
    result(t, "p1", "p2", 1, 1);
    result(t, "p3", "p4", 1, 1);
    for (const [a, b] of [
      ["p1", "p3"],
      ["p1", "p4"],
      ["p2", "p3"],
      ["p2", "p4"],
    ])
      result(t, a!, b!, 1, 0);
    t.config.tieDecisions["group:A"] = [
      ["p2", "p1"],
      ["p4", "p3"],
    ];
    expect(table(t).map((row) => row.entryId)).toEqual([
      "p2",
      "p1",
      "p4",
      "p3",
    ]);
    expect(settledTies(t.config, t.entries, t.matches)).toEqual([
      { key: "group:A", label: "Final table", entryIds: ["p2", "p1"] },
      { key: "group:A", label: "Final table", entryIds: ["p4", "p3"] },
    ]);
    // Now p2 and p3 are level, which nobody has decided.
    result(t, "p2", "p3", 0, 1);
    expect(t.last.ties.map((tie) => tie.entryIds.toSorted())).toEqual([
      ["p2", "p3"],
    ]);
    expect(settledTies(t.config, t.entries, t.matches)).toEqual([]);
  });

  it("shares a rank when nothing separates two entries", () => {
    const t = league();
    t.matches.forEach((match) => t.play(match.key, 1, 1));
    const rows = table(t);
    expect(rows.map((row) => row.rank)).toEqual([1, 1, 1, 1]);
    expect(openTies(rows, 3)).toHaveLength(1);
    expect(t.placements().complete).toBe(false);
  });
});

describe("Swiss", () => {
  const swiss = (n: number, swissRounds = 4) =>
    new Tournament(competition("chess", "swiss", { swissRounds }), n);

  function finish(t: Tournament, key: string, outcome: "a" | "b" | "draw") {
    const match = t.get(key);
    match.status = "completed";
    match.result = { type: "played", outcome };
    match.score = { white: "a" };
    return t.settle();
  }
  const open = (t: Tournament) =>
    t.matches.filter((match) => match.status !== "completed");

  it.each([4, 6, 7, 9, 10, 13])(
    "never repeats a pairing or a bye with %i players",
    (n) => {
      const rounds = Math.min(4, Math.floor(n / 2));
      const t = swiss(n, rounds);
      let turn = 0;
      while (open(t).length)
        finish(t, open(t)[0]!.key, (["a", "b", "draw"] as const)[turn++ % 3]!);

      const met = new Set<string>();
      const byes = new Set<string>();
      for (let round = 1; round <= rounds; round++) {
        const list = t.matches.filter((match) => match.round === round);
        const present = list.flatMap((match) =>
          match.sides.map((side) => side.entryId).filter(Boolean),
        );
        expect(new Set(present).size).toBe(n);
        for (const match of list) {
          const ids = match.sides.map((side) => side.entryId);
          if (match.result?.type === "bye") {
            expect(byes.has(ids[0]!)).toBe(false);
            byes.add(ids[0]!);
          } else {
            const pair = ids.toSorted().join("-");
            expect(met.has(pair)).toBe(false);
            met.add(pair);
          }
        }
      }
    },
  );

  it("pairs the next round only when the current one is finished", () => {
    const t = swiss(4, 3);
    finish(t, "SW-R1-M1", "a");
    expect(t.matches.every((match) => match.round === 1)).toBe(true);
    finish(t, "SW-R1-M2", "a");
    expect(t.matches.filter((match) => match.round === 2)).toHaveLength(2);
  });

  it("pairs again after a correction until the next round has started", () => {
    const t = swiss(4, 3);
    finish(t, "SW-R1-M1", "a");
    finish(t, "SW-R1-M2", "a");
    const before = t.sides("SW-R2-M1");
    finish(t, "SW-R1-M1", "b");
    expect(t.sides("SW-R2-M1")).not.toEqual(before);

    const started = t.get("SW-R2-M1");
    started.status = "live";
    const stands = t.sides("SW-R2-M1");
    finish(t, "SW-R1-M1", "a");
    expect(t.sides("SW-R2-M1")).toEqual(stands);
    expect(t.last.discards).toEqual([]);
  });

  it("remembers that the colours were swapped at the board", () => {
    const t = swiss(4, 2);
    const [white] = t.sides("SW-R1-M1");
    t.get("SW-R1-M1").score = { white: "b" };
    const match = t.get("SW-R1-M1");
    match.status = "completed";
    match.result = { type: "played", outcome: "a" };
    t.settle();
    finish(t, "SW-R1-M2", "b");
    // Both winners had black, so the higher seed gets white now.
    expect(t.sides("SW-R2-M1")[0]).toBe(white);
  });

  it("gives a point for a bye", () => {
    const t = swiss(3, 2);
    const bye = t.matches.find((match) => match.result?.type === "bye")!;
    const rows = computeStandings(
      t.config,
      t.entries.map((entry) => entry.id),
      t.matches,
      "swiss",
    );
    const row = rows.find((r) => r.entryId === bye.sides[0]!.entryId)!;
    expect(row).toMatchObject({ points: 1, played: 0, won: 0 });
  });
});

describe("Ranked rounds", () => {
  const darts = (structure: Partial<Structure> = {}) =>
    competition(
      "darts",
      "rounds",
      { finalSize: 3, ...structure },
      { turns: 1, countback: false },
    );

  it("cuts to the top half, rounded up", () => {
    expect(cutSize(darts(), 46)).toBe(23);
    expect(cutSize(darts(), 7)).toBe(4);
    expect(cutSize(darts(), 3)).toBe(0);
    expect(cutSize(darts({ cut: { mode: "count", value: 8 } }), 20)).toBe(8);
    // The eight who got through play the final, not another cut to seven.
    expect(cutSize(darts({ cut: { mode: "count", value: 8 } }), 8)).toBe(0);
    expect(cutSize(darts({ cut: { mode: "count", value: 8 } }), 9)).toBe(8);
    expect(cutSize(darts({ cut: { mode: "none" } }), 20)).toBe(0);
  });

  it("starts the next round with the qualifiers only", () => {
    const t = new Tournament(darts(), 6);
    t.playField("RD-R1-H1-T1", {
      p1: 10,
      p2: 50,
      p3: 30,
      p4: 40,
      p5: 5,
      p6: 1,
    });
    const next = t.get("RD-R2-H1-T1").field.map((slot) => slot.entryId);
    expect(next.toSorted()).toEqual(["p2", "p3", "p4"]);
  });

  it("lets everyone tied on the cut line through", () => {
    const t = new Tournament(darts(), 6);
    t.playField("RD-R1-H1-T1", {
      p1: 50,
      p2: 40,
      p3: 30,
      p4: 30,
      p5: 30,
      p6: 1,
    });
    const next = t.get("RD-R2-H1-T1").field.map((slot) => slot.entryId);
    expect(next).toHaveLength(5);
    expect(new Set(next).size).toBe(5);
  });

  it("waits for a decider when the competition asks for one", () => {
    const t = new Tournament(darts({ cutTies: "decider" }), 6);
    t.playField("RD-R1-H1-T1", {
      p1: 50,
      p2: 40,
      p3: 30,
      p4: 30,
      p5: 2,
      p6: 1,
    });
    expect(t.last.ties).toEqual([
      { key: "round:1", label: "Round 1", entryIds: ["p3", "p4"] },
    ]);
    expect(t.matches).toHaveLength(1);

    t.config.tieDecisions["round:1"] = [["p4", "p3"]];
    t.settle();
    const next = t.get("RD-R2-H1-T1").field.map((slot) => slot.entryId);
    expect(next.toSorted()).toEqual(["p1", "p2", "p4"]);
  });

  it("asks again when a correction adds someone to a settled tie", () => {
    const t = new Tournament(
      darts({
        cut: { mode: "count", value: 2 },
        finalSize: 2,
        cutTies: "decider",
      }),
      4,
    );
    const scores = { p1: 90, p2: 50, p3: 50, p4: 40 };
    t.config.tieDecisions["round:1"] = [["p2", "p3"]];
    t.playField("RD-R1-H1-T1", scores);
    expect(t.matches).toHaveLength(2);
    t.playField("RD-R1-H1-T1", { ...scores, p4: 50 });
    expect(t.last.ties[0]!.entryIds.toSorted()).toEqual(["p2", "p3", "p4"]);
    expect(t.matches).toHaveLength(1);
  });

  it("treats a round that only one player survives as the final", () => {
    const t = new Tournament(darts({ cut: { mode: "percent", value: 20 } }), 5);
    t.playField("RD-R1-H1-T1", { p1: 50, p2: 40, p3: 40, p4: 30, p5: 20 });
    expect(t.last.ties[0]!.entryIds.toSorted()).toEqual(["p2", "p3"]);
    expect(t.placements().complete).toBe(false);
    t.config.tieDecisions["round:1"] = [["p3", "p2"]];
    t.settle();
    expect(t.matches).toHaveLength(1);
    expect(t.placements().placements.slice(0, 3)).toEqual([
      { entryId: "p1", place: 1 },
      { entryId: "p3", place: 2 },
      { entryId: "p2", place: 3 },
    ]);
  });

  it("ends with the round in which only one driver gets a time", () => {
    const t = new Tournament(competition("nfs", "rounds"), 8);
    const run = { penaltyMs: 0, bestLapMs: null, vehicle: "" };
    const match = t.get("RD-R1-H1-T1");
    for (const slot of match.field)
      slot.data =
        slot.entryId === "p5"
          ? { ...run, status: "finished", timeMs: 90_000 }
          : { ...run, status: "dnf", timeMs: null };
    match.status = "completed";
    match.result = { type: "played", outcome: null };
    t.settle();
    expect(t.matches).toHaveLength(1);
    expect(computeRound(t.config, 1, t.matches)).toMatchObject({ final: true });
    // Seven people cannot all be second.
    expect(t.last.ties[0]!.entryIds).toHaveLength(7);
    expect(t.placements().complete).toBe(false);
  });

  it("has no champion when nobody in the final has a result", () => {
    const t = new Tournament(darts(), 6);
    const none = { p1: null, p2: null, p3: null };
    t.playField("RD-R1-H1-T1", { p1: 9, p2: 8, p3: 7, p4: 3, p5: 2, p6: 1 });
    t.playField("RD-R2-H1-T1", none);
    expect(t.placements()).toEqual({ complete: false, placements: [] });
    // One result is enough for a champion. The others still share second place.
    t.playField("RD-R2-H1-T1", { ...none, p2: 1 });
    expect(t.last.ties[0]!.entryIds.toSorted()).toEqual(["p1", "p3"]);
    t.config.tieDecisions["round:2"] = [["p3", "p1"]];
    t.settle();
    expect(t.placements().placements[0]).toEqual({ entryId: "p2", place: 1 });
    expect(t.placements().complete).toBe(true);
  });

  it("never sends an absent player through", () => {
    const t = new Tournament(darts(), 6);
    t.playField("RD-R1-H1-T1", {
      p1: 5,
      p2: 4,
      p3: null,
      p4: null,
      p5: null,
      p6: null,
    });
    const next = t.get("RD-R2-H1-T1").field.map((slot) => slot.entryId);
    expect(next.toSorted()).toEqual(["p1", "p2"]);
  });

  it("keeps the next round when a correction leaves the same qualifiers", () => {
    const t = new Tournament(darts(), 6);
    const scores = { p1: 10, p2: 50, p3: 30, p4: 40, p5: 5, p6: 1 };
    t.playField("RD-R1-H1-T1", scores);
    t.playField("RD-R2-H1-T1", { p2: 1, p3: 2, p4: 3 });
    expect(t.playField("RD-R1-H1-T1", { ...scores, p2: 45 }).discards).toEqual(
      [],
    );
    expect(t.playField("RD-R1-H1-T1", { ...scores, p1: 99 }).discards).toEqual([
      "RD-R2-H1-T1",
    ]);
    expect(t.get("RD-R2-H1-T1").status).toBe("scheduled");
  });

  it("orders everyone by the round they reached, then by score", () => {
    const t = new Tournament(darts(), 6);
    t.playField("RD-R1-H1-T1", {
      p1: 10,
      p2: 50,
      p3: 30,
      p4: 40,
      p5: 5,
      p6: null,
    });
    t.playField("RD-R2-H1-T1", { p2: 1, p3: 2, p4: 3 });
    expect(t.placements()).toEqual({
      complete: true,
      placements: [
        { entryId: "p4", place: 1 },
        { entryId: "p3", place: 2 },
        { entryId: "p2", place: 3 },
        { entryId: "p1", place: 4 },
        { entryId: "p5", place: 5 },
      ],
    });
  });

  it("asks for a decision when the final has a level podium", () => {
    const t = new Tournament(darts(), 3);
    t.playField("RD-R1-H1-T1", { p1: 9, p2: 9, p3: 1 });
    expect(t.last.ties[0]!.entryIds.toSorted()).toEqual(["p1", "p2"]);
    expect(t.placements().complete).toBe(false);
  });

  it("splits entries over heats and repeats them for every run", () => {
    const t = new Tournament(
      competition("nfs", "rounds", {
        heatSize: 4,
        runs: 2,
        cut: { mode: "none" },
      }),
      10,
    );
    expect(t.matches).toHaveLength(6);
    const firstRun = t.matches
      .slice(0, 3)
      .flatMap((match) => match.field.map((slot) => slot.entryId));
    expect(new Set(firstRun).size).toBe(10);
    expect(Math.max(...t.matches.map((m) => m.field.length))).toBe(4);
    expect(computeRound(t.config, 1, t.matches).rows).toHaveLength(10);
  });
});

it.each([
  [2, 2, 1],
  [5, 2, 1],
  [6, 2, 2],
  [12, 2, 4],
  [16, 2, 4],
  [24, 2, 8],
  [84, 2, 16],
  [12, 3, 2],
])(
  "suggests for %i entries with %i through: %i groups",
  (count, through, groups) => {
    expect(suggestedGroups(count, through)).toBe(groups);
  },
);

describe("Chess with six groups and double elimination", () => {
  const six = { groupCount: 6, qualifiersPerGroup: 2 };
  const bracket = (sport: Sport, structure: Partial<Structure>) =>
    Object.fromEntries(
      drawCompetition(
        competition(sport, "groups_knockout", { ...six, ...structure }),
        people(24),
      )
        .matches.filter((match) => match.stage === "knockout")
        .map((match) => [
          match.key.replace("KO-", ""),
          match.sides
            .map(({ source }) =>
              source.type === "group"
                ? `${source.place}${source.group}`
                : "matchKey" in source
                  ? `${source.type} ${source.matchKey.replace("KO-", "")}`
                  : source.type,
            )
            .join(" v "),
        ]),
    );

  it("follows the bracket of the organiser", () => {
    expect(bracket("chess", { elimination: "double" })).toEqual({
      // Matches 1 to 4 of the picture are the ones without a bye.
      "U1-M1": "1A v bye",
      "U1-M2": "2B v 2C",
      "U1-M3": "1C v bye",
      "U1-M4": "1E v 2F",
      "U1-M5": "1B v bye",
      "U1-M6": "2A v 2D",
      "U1-M7": "1D v bye",
      "U1-M8": "1F v 2E",
      // 5 to 8
      "U2-M1": "winner U1-M1 v winner U1-M2",
      "U2-M2": "winner U1-M3 v winner U1-M4",
      "U2-M3": "winner U1-M5 v winner U1-M6",
      "U2-M4": "winner U1-M7 v winner U1-M8",
      // 12, 11, 10 and 9
      "L1-M1": "loser U2-M4 v loser U1-M2",
      "L1-M2": "loser U2-M3 v loser U1-M4",
      "L1-M3": "loser U2-M2 v loser U1-M6",
      "L1-M4": "loser U2-M1 v loser U1-M8",
      // 14 and 13
      "L2-M1": "winner L1-M1 v winner L1-M2",
      "L2-M2": "winner L1-M3 v winner L1-M4",
      // 15 and 16
      "U3-M1": "winner U2-M1 v winner U2-M2",
      "U3-M2": "winner U2-M3 v winner U2-M4",
      // 17 and 18
      "L3-M1": "loser U3-M1 v winner L2-M1",
      "L3-M2": "loser U3-M2 v winner L2-M2",
      // Beyond the picture
      "U4-M1": "winner U3-M1 v winner U3-M2",
      "L4-M1": "winner L3-M1 v winner L3-M2",
      "L5-M1": "loser U4-M1 v winner L4-M1",
      F1: "winner U4-M1 v winner L5-M1",
    });
  });

  it("numbers the matches like the bracket of the organiser", () => {
    const { matches } = drawCompetition(
      competition("chess", "groups_knockout", {
        ...six,
        elimination: "double",
      }),
      people(24),
    );
    const numbers = matchNumbers("chess", matches);
    const shown = matches
      .filter((match) => numbers.has(match.key))
      .sort((x, y) => numbers.get(x.key)! - numbers.get(y.key)!)
      .map(
        (match) =>
          `${matchLabel(match, knockoutRounds(matches), numbers)}: ${match.sides
            .map((side) => numberedSource(side.source, matches, numbers))
            .join(" v ")}`,
      );
    expect(shown).toEqual([
      "Round 1, match 1: 2nd in Group B v 2nd in Group C",
      "Round 1, match 2: 1st in Group E v 2nd in Group F",
      "Round 1, match 3: 2nd in Group A v 2nd in Group D",
      "Round 1, match 4: 1st in Group F v 2nd in Group E",
      "Round 2, match 5: 1st in Group A v Winner of 1",
      "Round 2, match 6: 1st in Group C v Winner of 2",
      "Round 2, match 7: 1st in Group B v Winner of 3",
      "Round 2, match 8: 1st in Group D v Winner of 4",
      "Losers Round 1, match 9: Loser of 5 v Loser of 4",
      "Losers Round 1, match 10: Loser of 6 v Loser of 3",
      "Losers Round 1, match 11: Loser of 7 v Loser of 2",
      "Losers Round 1, match 12: Loser of 8 v Loser of 1",
      "Losers Round 2, match 13: Winner of 10 v Winner of 9",
      "Losers Round 2, match 14: Winner of 12 v Winner of 11",
      "Round 3, match 15: Winner of 5 v Winner of 6",
      "Round 3, match 16: Winner of 7 v Winner of 8",
      "Losers Round 3, match 17: Loser of 15 v Winner of 14",
      "Losers Round 3, match 18: Loser of 16 v Winner of 13",
      "Round 4, match 19: Winner of 15 v Winner of 16",
      "Losers Round 4, match 20: Winner of 17 v Winner of 18",
      "Losers Round 5, match 21: Loser of 19 v Winner of 20",
      "Final: Winner of 19 v Winner of 21",
    ]);
    expect(matchNumbers("fifa", matches).size).toBe(0);
  });

  it.each(Array.from({ length: 30 }, (_, index) => index + 3))(
    "never numbers a match before those it waits for: %i players",
    (count) => {
      const { matches } = drawCompetition(
        competition("chess", "knockout", { elimination: "double" }),
        people(count),
      );
      const numbers = matchNumbers("chess", matches);
      // Everyone but the champion loses twice, without the second final.
      expect(numbers.size).toBe(count * 2 - 2);
      for (const match of matches)
        for (const { source } of match.sides)
          if ("matchKey" in source && numbers.has(source.matchKey))
            expect(numbers.get(source.matchKey)).toBeLessThan(
              numbers.get(match.key)!,
            );
    },
  );

  it("leaves single elimination and other sports as they were", () => {
    const single = bracket("chess", { elimination: "single" });
    expect([single["R1-M3"], single["R1-M7"]]).toEqual([
      "1D v bye",
      "1C v bye",
    ]);
    for (const sport of ["fifa", "table-tennis"] as const) {
      const double = bracket(sport, { elimination: "double" });
      expect([double["U1-M3"], double["U1-M7"]]).toEqual([
        "1D v bye",
        "1C v bye",
      ]);
    }
  });
});

describe("Filling pairs", () => {
  it("puts someone in every match before anyone gets an opponent", () => {
    expect(
      fillPairs(
        [
          ["a", null],
          [null, null],
          [null, "b"],
          [null, null],
        ],
        ["c", "d", "e"],
      ),
    ).toEqual([
      ["a", "e"],
      ["c", null],
      [null, "b"],
      ["d", null],
    ]);
  });
});

describe("Groups and a final", () => {
  const cut = {
    mode: "groups" as const,
    groups: [6, 4, 2],
    size: 4,
    through: 2,
  };
  const racing = (structure: Partial<Structure> = {}) =>
    competition("nfs", "rounds", { cut, cutTies: "decider", ...structure });
  const run = { penaltyMs: 0, bestLapMs: null, vehicle: "" };
  const number = (id: string) => Number(id.slice(1));
  /** The lower number is faster, unless a time is given. Null is a DNF. */
  function race(
    t: Tournament,
    key: string,
    times: Record<string, number | null> = {},
  ) {
    const match = t.get(key);
    for (const slot of match.field) {
      const time = times[slot.entryId];
      slot.data =
        time === null
          ? { ...run, status: "dnf", timeMs: null }
          : {
              ...run,
              status: "finished",
              timeMs: time ?? 60_000 + number(slot.entryId),
            };
      slot.version++;
    }
    match.status = "completed";
    match.result = { type: "played", outcome: null };
    return t.settle();
  }
  const of = (t: Tournament, round: number) =>
    t.matches.filter((match) => match.round === round);
  const raceRound = (t: Tournament, round: number) =>
    of(t, round).forEach((match) => race(t, match.key));
  const drivers = (t: Tournament, round: number) =>
    of(t, round).map((match) => match.field.map((slot) => slot.entryId));

  it("goes from 24 drivers in six groups to a final of four", () => {
    const t = new Tournament(racing(), 24);
    expect(drivers(t, 1).map((group) => group.length)).toEqual(
      Array(6).fill(4),
    );
    // Nobody moves on before every group is closed.
    race(t, "RD-R1-H1-T1");
    expect(of(t, 2)).toEqual([]);
    of(t, 1)
      .slice(1)
      .forEach((match) => race(t, match.key));

    for (const [round, sizes] of [
      [2, [3, 3, 3, 3]],
      [3, [4, 4]],
      [4, [4]],
    ] as const) {
      const before = drivers(t, round - 1);
      const now = drivers(t, round);
      expect(now.map((group) => group.length)).toEqual(sizes);
      // The two best of every group are in, and nobody else.
      expect(now.flat().toSorted()).toEqual(
        before
          .flatMap((group) =>
            group.toSorted((x, y) => number(x) - number(y)).slice(0, 2),
          )
          .toSorted(),
      );
      if (round < 4)
        // Two from the same group do not meet again at once.
        for (const group of now)
          for (const old of before)
            expect(group.filter((id) => old.includes(id)).length).toBeLessThan(
              2,
            );
      expect(t.placements().complete).toBe(false);
      raceRound(t, round);
    }
    expect(of(t, 5)).toEqual([]);
    expect(roundLabel(of(t, 4)[0]!, t.config.structure)).toBe("Final");

    const { complete, placements } = t.placements();
    expect(complete).toBe(true);
    expect(placements).toHaveLength(24);
    expect(placements.map((row) => row.place)).toEqual([
      ...[1, 2, 3, 4],
      ...[5, 5, 7, 7],
      ...[9, 9, 9, 9],
      ...Array(6).fill(13),
      ...Array(6).fill(19),
    ]);
  });

  it("ranks and cuts inside each group, however slow it is", () => {
    const t = new Tournament(racing(), 24);
    const slow = Object.fromEntries(
      drivers(t, 1)[2]!.map((id, index) => [id, 200_000 + index]),
    );
    race(t, "RD-R1-H3-T1", slow);
    const tables = groupTables(computeRound(t.config, 1, t.matches));
    expect(tables.map(({ group }) => group).join("")).toBe("ABCDEF");
    expect(tables[2]).toMatchObject({ complete: true, cut: 2, final: false });
    expect(tables[2]!.rows.map((row) => [row.rank, row.qualified])).toEqual([
      [1, true],
      [2, true],
      [3, false],
      [4, false],
    ]);
    // The others are still driving.
    expect(tables[0]).toMatchObject({ complete: false });
    expect(tables[0]!.rows.every((row) => row.qualified === null)).toBe(true);
  });

  it("asks who goes through when second place is level", () => {
    const t = new Tournament(racing(), 24);
    const [a, b, c, d] = drivers(t, 1)[1]!;
    race(t, "RD-R1-H2-T1", {
      [a!]: 60_000,
      [b!]: 61_000,
      [c!]: 61_000,
      [d!]: 62_000,
    });
    for (const match of of(t, 1)) if (match.group !== "B") race(t, match.key);
    expect(t.last.ties).toEqual([
      { key: "round:1", label: "Group B, round 1", entryIds: [b, c] },
    ]);
    expect(of(t, 2)).toEqual([]);
    t.config.tieDecisions["round:1"] = [[c!, b!]];
    t.settle();
    expect(drivers(t, 2).flat()).toContain(c);
    expect(drivers(t, 2).flat()).not.toContain(b);
    expect(drivers(t, 2).flat()).toHaveLength(12);
  });

  it("keeps groups an organiser changed, until other people qualify", () => {
    const t = new Tournament(racing(), 24);
    raceRound(t, 1);
    const [one, two] = of(t, 2);
    [one!.field[0], two!.field[0]] = [two!.field[0]!, one!.field[0]!];
    const changed = drivers(t, 2);
    t.settle();
    expect(drivers(t, 2)).toEqual(changed);

    race(t, "RD-R2-H1-T1");
    // The two who go through swap places: nothing is lost.
    const [first, second, third] = drivers(t, 1)[0]!.toSorted(
      (x, y) => number(x) - number(y),
    );
    race(t, "RD-R1-H1-T1", { [first!]: 60_005, [second!]: 60_000 });
    expect(drivers(t, 2)).toEqual(changed);
    // Someone else goes through: round 2 starts again.
    expect(race(t, "RD-R1-H1-T1", { [third!]: 1000 }).discards).toEqual([
      "RD-R2-H1-T1",
    ]);
    expect(drivers(t, 2).flat()).toContain(third);
  });

  it("uses fewer groups when too few are left, and still ends", () => {
    const t = new Tournament(racing(), 24);
    // Only the first two groups have anyone with a time.
    for (const [index, match] of of(t, 1).entries())
      race(
        t,
        match.key,
        index < 2
          ? {}
          : Object.fromEntries(match.field.map((slot) => [slot.entryId, null])),
      );
    expect(drivers(t, 2).map((group) => group.length)).toEqual([4]);
    raceRound(t, 2);
    expect(t.placements().complete).toBe(true);

    // With one time in the whole round, that driver has won.
    const alone = new Tournament(racing(), 24);
    for (const match of of(alone, 1))
      race(
        alone,
        match.key,
        Object.fromEntries(
          match.field.map((slot) => [
            slot.entryId,
            slot.entryId === "p7" ? 60_000 : null,
          ]),
        ),
      );
    expect(of(alone, 2)).toEqual([]);
    expect(computeRound(alone.config, 1, alone.matches)).toMatchObject({
      final: true,
      rows: expect.arrayContaining([
        expect.objectContaining({ entryId: "p7", rank: 1, group: null }),
      ]),
    });
  });

  it.each([
    [12, 2, 4],
    [11, 2, 4],
    [9, 2, 4],
    [8, 2, 2],
    [5, 2, 1],
    [8, 3, 2],
    [5, 3, 2],
    [4, 3, 1],
    [2, 3, 1],
    [4, 4, 1],
  ])("puts %i drivers of round %i in %i groups", (count, round, groups) => {
    const rows = people(count).map(({ id }, index) => ({
      entryId: id,
      group: "ABCDEF"[index % 6]!,
      rank: Math.floor(index / 6) + 1,
    }));
    const next = nextGroups(cut, round, rows);
    expect(next).toHaveLength(groups);
    expect(next.flat().toSorted()).toEqual(
      people(count)
        .map((p) => p.id)
        .toSorted(),
    );
    const sizes = next.map((group) => group.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThan(2);
  });

  it("repeats every group for each run", () => {
    const t = new Tournament(racing({ runs: 2 }), 24);
    expect(t.matches).toHaveLength(12);
    of(t, 1)
      .slice(0, 6)
      .forEach((match) => race(t, match.key));
    expect(of(t, 2)).toEqual([]);
    of(t, 1)
      .slice(6)
      .forEach((match) => race(t, match.key));
    expect(of(t, 2)).toHaveLength(8);
    expect(
      t.matches.map((match) => roundLabel(match, t.config.structure)),
    ).toContain("Group B, round 1, run 2");
  });

  it("explains which groups cannot be drawn", () => {
    const problem = (count: number, groups: (string | null)[] = []) =>
      drawProblem(
        racing(),
        people(count).map((entry, i) => ({
          ...entry,
          group: groups[i] ?? null,
        })),
      );
    expect(problem(24)).toBeNull();
    expect(problem(12)).toBeNull();
    expect(problem(25)).toMatch(/too many for 6 groups of 4/);
    expect(problem(11)).toMatch(/Group [A-F] needs at least two/);
    expect(problem(14, Array(5).fill("A"))).toMatch(/Group A has 5 players/);
  });

  it("refuses rounds that cannot be filled", () => {
    const check = (more: object) =>
      structureSchema.shape.cut.safeParse({ ...cut, ...more }).success;
    expect(check({})).toBe(true);
    expect(check({ groups: [6, 5] })).toBe(false);
    expect(check({ groups: [6, 4, 3] })).toBe(false);
    expect(check({ groups: [6, 4, 2], through: 1 })).toBe(false);
    expect(check({ size: 2 })).toBe(false);
    expect(check({ groups: [] })).toBe(false);
  });
});

describe("Arranged groups", () => {
  const entries = (...groups: (string | null)[]) =>
    people(groups.length).map((entry, i) => ({ ...entry, group: groups[i]! }));
  const show = (list: EntryData[], count: number) =>
    [...arrangedGroups(list, count).values()].map((ids) => ids.join(" "));

  it("spreads the seeds until somebody has arranged them", () => {
    expect(show(people(8), 2)).toEqual(["p1 p4 p5 p8", "p2 p3 p6 p7"]);
    expect(show(people(8), 4)).toEqual(["p1 p8", "p2 p7", "p3 p6", "p4 p5"]);
  });

  it("keeps uneven groups and puts newcomers in the smallest", () => {
    expect(show(entries("A", "A", "A", "B", null), 2)).toEqual([
      "p1 p2 p3",
      "p4 p5",
    ]);
  });

  it("keeps the order inside each group through the seeds", () => {
    const groups = [["x", "y", "z"], ["q"], ["r", "s"]];
    const order = groupOrder(groups);
    expect(order).toEqual(["x", "q", "r", "y", "s", "z"]);
    const list = order.map((id, i) => ({
      id,
      seed: i + 1,
      group: "ABC"[groups.findIndex((group) => group.includes(id))]!,
    }));
    expect([...arrangedGroups(list, 3).values()]).toEqual(groups);
  });

  it("names the group that is too small for the draw", () => {
    const two = (qualifiersPerGroup: number) =>
      competition("chess", "groups_knockout", {
        groupCount: 2,
        qualifiersPerGroup,
      });
    const list = entries("A", "A", "A", "A", "B");
    expect(drawProblem(two(1), list)).toMatch(/Group B needs at least two/);
    expect(drawProblem(two(3), entries("A", "A", "A", "B", "B"))).toMatch(
      /Group B has 2 entries, but 3/,
    );
    expect(drawProblem(two(2), entries("A", "A", "A", "B", "B"))).toBeNull();
  });
});

describe("Double elimination", () => {
  const cup = (n: number) =>
    new Tournament(
      competition("fifa", "knockout", { elimination: "double" }),
      n,
    );
  const next = (t: Tournament) =>
    t.matches.find(
      (match) =>
        match.status === "scheduled" &&
        match.sides.every((side) => side.entryId),
    );
  const labels = (t: Tournament) =>
    new Set(
      t.matches.map((match) => matchLabel(match, knockoutRounds(t.matches))),
    );
  /** Up to the final, with the better seed always winning. */
  const toFinal = (n = 4) => {
    const t = cup(n);
    for (let match = next(t); match && match.key !== "KO-F1"; match = next(t)) {
      const [a, b] = t.sides(match.key).map((id) => Number(id!.slice(1)));
      t.play(match.key, a! < b! ? 1 : 0, a! < b! ? 0 : 1);
    }
    return t;
  };

  it("puts out exactly those who lose twice, from 3 to 32 players", () => {
    // The same results every time: a small generator instead of chance.
    let state = 7;
    const flip = () =>
      (state = (state * 1103515245 + 12345) % 2 ** 31) > 2 ** 30;
    for (let n = 3; n <= 32; n++)
      for (let time = 0; time < 3; time++) {
        const t = cup(n);
        const losses = new Map<string, number>();
        let played = 0;
        for (let match = next(t); match; match = next(t)) {
          const rounds = match.sides.map(({ source }) =>
            "matchKey" in source ? t.get(source.matchKey).round : 0,
          );
          expect(Math.max(...rounds)).toBeLessThan(match.round);
          const a = flip();
          const loser = t.sides(match.key)[a ? 1 : 0]!;
          losses.set(loser, (losses.get(loser) ?? 0) + 1);
          expect(losses.get(loser)).toBeLessThanOrEqual(2);
          t.play(match.key, a ? 1 : 0, a ? 0 : 1);
          played++;
        }
        const { complete, placements } = t.placements();
        expect(complete).toBe(true);
        expect(placements).toHaveLength(n);
        const champion = placements.find((row) => row.place === 1)!.entryId;
        const lost = losses.get(champion) ?? 0;
        expect(lost).toBeLessThanOrEqual(1);
        expect(played).toBe(2 * n - 2 + lost);
        for (const { id } of t.entries)
          if (id !== champion) expect(losses.get(id)).toBe(2);
        for (const place of [2, 3])
          expect(placements.filter((row) => row.place === place)).toHaveLength(
            1,
          );
      }
  });

  it("ends after one match when the upper player wins the final", () => {
    const t = toFinal();
    expect(t.sides("KO-F1")).toEqual(["p1", "p2"]);
    expect(t.placements().complete).toBe(false);
    t.play("KO-F1", 1, 0);
    expect(next(t)).toBeUndefined();
    expect(t.placements().placements).toEqual([
      { entryId: "p1", place: 1 },
      { entryId: "p2", place: 2 },
      { entryId: "p3", place: 3 },
      { entryId: "p4", place: 4 },
    ]);
  });

  it("plays a second match when the lower player wins the first", () => {
    const t = toFinal();
    t.play("KO-F1", 0, 1);
    expect(t.placements().complete).toBe(false);
    expect(t.sides("KO-F2")).toEqual(["p1", "p2"]);
    t.play("KO-F2", 0, 1);
    expect(t.placements().placements[0]).toEqual({ entryId: "p2", place: 1 });
    // The upper player can still turn it around.
    t.play("KO-F2", 1, 0);
    expect(t.placements().placements[0]).toEqual({ entryId: "p1", place: 1 });
  });

  it("asks before a correction removes a second match with a score", () => {
    const t = toFinal();
    t.play("KO-F1", 0, 1);
    expect(t.play("KO-F1", 1, 0).discards).toEqual([]);
    t.play("KO-F1", 0, 1);
    t.play("KO-F2", 0, 1);
    const result = t.play("KO-F1", 1, 0);
    expect(result.discards).toEqual(["KO-F2"]);
    expect(result.removed).toEqual(["KO-F2"]);
    expect(t.placements().placements[0]).toEqual({ entryId: "p1", place: 1 });
  });

  it("repairs both brackets when an early result is corrected", () => {
    const t = toFinal();
    // p4 beat p1 after all, so p1 plays on in the lower bracket.
    const result = t.play("KO-U1-M1", 0, 1);
    expect(t.sides("KO-U2-M1")[0]).toBe("p4");
    expect(t.sides("KO-L1-M1")[0]).toBe("p1");
    expect(result.discards.toSorted()).toEqual([
      "KO-L1-M1",
      "KO-L2-M1",
      "KO-U2-M1",
    ]);
    expect(t.sides("KO-F1")).toEqual([null, null]);
  });

  it("sends nobody to a lower match without an opponent", () => {
    const t = cup(5);
    const lower = t.matches.filter((match) => match.key.startsWith("KO-L"));
    expect(
      lower.flatMap((match) => match.sides.map((side) => side.source.type)),
    ).not.toContain("bye");
    expect(lower).toHaveLength(3);
  });

  it("names the rounds, whether or not there is a second final", () => {
    const names = [
      "Upper quarter-final",
      "Upper semi-final",
      "Upper final",
      "Lower round 1",
      "Lower round 2",
      "Lower round 3",
      "Lower final",
      "Final",
    ];
    const t = toFinal(8);
    expect(labels(t)).toEqual(new Set(names));
    t.play("KO-F1", 0, 1);
    expect(labels(t)).toEqual(new Set([...names, "Final, match 2"]));
  });

  it("follows groups, with everyone in the upper bracket", () => {
    const t = new Tournament(
      competition("table-tennis", "groups_knockout", {
        groupCount: 3,
        qualifiersPerGroup: 2,
        elimination: "double",
      }),
      9,
    );
    const first = t.matches.filter((match) => match.key.startsWith("KO-U1"));
    const sources = first.flatMap((match) =>
      match.sides.map((side) => side.source.type),
    );
    expect(sources.filter((type) => type === "group")).toHaveLength(6);
    expect(sources.filter((type) => type === "bye")).toHaveLength(2);
    expect(t.matches.some((match) => match.thirdPlace)).toBe(false);
  });

  it("needs three players", () => {
    const { config } = cup(3);
    expect(drawProblem(config, people(2))).toMatch(/at least three/);
    expect(drawProblem(config, people(3))).toBeNull();
  });
});

describe("buildKnockout", () => {
  it("links every match to the two before it", () => {
    const slots = seedSlots(
      people(8).map((p): Source => ({ type: "entry", entryId: p.id })),
    );
    const matches = buildKnockout(slots, true);
    expect(matches).toHaveLength(8);
    expect(matches.find((match) => match.key === "KO-R3-M1")!.sides).toEqual([
      { source: { type: "winner", matchKey: "KO-R2-M1" }, entryId: null },
      { source: { type: "winner", matchKey: "KO-R2-M2" }, entryId: null },
    ]);
  });
});
