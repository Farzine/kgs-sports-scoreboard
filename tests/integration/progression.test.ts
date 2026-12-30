import { matchNumbers } from "@/tournament/numbers";
import { describe, expect, it } from "vitest";
import {
  addEntries,
  arrangeGroups,
  confirmResults,
  createCompetition,
  clearDraw,
  decideTie,
  fillSchedule,
  makeDraw,
  removeEntry,
  updateCompetition,
} from "@/server/competitions";
import {
  addExtraMatch,
  awardWalkover,
  finalizeMatch,
  reopenMatch,
  resetMatch,
  restoreMatch,
  saveEntry,
  saveScore,
  editMatch,
  scheduleMatch,
  startMatch,
  swapPlayers,
} from "@/server/matches";
import {
  Audits,
  Competitions,
  Entries,
  Events,
  Matches,
} from "@/server/models";
import { toId } from "@/server/records";
import { loadCompetitions } from "@/server/views";
import { sports } from "@/sports";
import {
  admin,
  competitionInput,
  goals,
  makeUser,
  newCompetition,
  newEvent,
  newPeople,
  setupDatabase,
  TestCompetition,
} from "../helpers/db";

setupDatabase();

const target = (match: { id: string; version: number }, confirmed = false) => ({
  matchId: match.id,
  version: match.version,
  confirmed,
});

describe("Finalising a knockout match", () => {
  it("advances the winner, records who did it and raises the revision", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "knockout", 4);
    const before = await Events.findById(eventId).lean();

    await cup.finalize("KO-R1-M1", goals(3, 1));

    expect(await cup.sides("KO-R2-M1")).toEqual([1, null]);
    expect(await cup.sides("KO-3RD")).toEqual([4, null]);
    const after = await Events.findById(eventId).lean();
    expect(after!.revision).toBe(before!.revision + 1);
    expect((await Competitions.findById(cup.id).lean())!.status).toBe("live");
    const match = await cup.match("KO-R1-M1");
    const audit = await Audits.findOne({ matchId: toId(match.id) }).lean();
    expect(audit).toMatchObject({
      action: "match.finalized",
      userName: "Admin",
    });
    expect(audit!.summary).toContain("Player 01 v Player 04, 3-1");
  });

  it("saves nothing when the result is not valid", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    await expect(cup.finalize("KO-R1-M1", goals(1, 1))).rejects.toThrow(
      /penalty shootout/,
    );
    expect((await cup.match("KO-R1-M1")).status).toBe("scheduled");
    await cup.finalize("KO-R1-M1", goals(1, 1, [4, 5]));
    expect(await cup.sides("KO-R2-M1")).toEqual([4, null]);
  });

  it("refuses a match without both players", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    await expect(cup.finalize("KO-R2-M1", goals(1, 0))).rejects.toThrow(
      /Both players/,
    );
  });

  it("accepts the same result only once", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    const match = await cup.match("KO-R1-M1");
    const send = () =>
      finalizeMatch(admin, { ...target(match), score: goals(2, 0) });
    const results = await Promise.allSettled([send(), send()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const audits = await Audits.countDocuments({
      matchId: toId(match.id),
      action: "match.finalized",
    });
    expect(audits).toBe(1);
  });

  it("keeps both results when two matches finish at the same moment", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 8);
    await Promise.all(
      [1, 2, 3, 4].map((n) => cup.finalize(`KO-R1-M${n}`, goals(1, 0))),
    );
    expect(await cup.sides("KO-R2-M1")).toEqual([1, 4]);
    expect(await cup.sides("KO-R2-M2")).toEqual([2, 3]);
  });

  it("rejects a form that was opened before someone else saved", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    const match = await cup.match("KO-R1-M1");
    await saveScore(admin, { ...target(match), score: goals(1, 0) });
    await expect(
      saveScore(admin, { ...target(match), score: goals(0, 1) }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect((await cup.match("KO-R1-M1")).score).toMatchObject({
      goals: { a: 1, b: 0 },
    });
  });

  it("gives a walkover without inventing goals", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    await awardWalkover(admin, {
      ...target(await cup.match("KO-R1-M1")),
      winner: "b",
    });
    expect(await cup.sides("KO-R2-M1")).toEqual([4, null]);
    expect((await cup.match("KO-R1-M1")).score).toBeNull();
  });
});

describe("Correcting a final result", () => {
  async function playedCup() {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    await cup.finalize("KO-R1-M1", goals(1, 0));
    await cup.finalize("KO-R1-M2", goals(1, 0));
    await cup.finalize("KO-R2-M1", goals(2, 0));
    await cup.finalize("KO-3RD", goals(0, 2));
    return cup;
  }

  it("keeps later rounds when the winner stays the same", async () => {
    const cup = await playedCup();
    await cup.correct("KO-R1-M1", goals(4, 0));
    expect((await cup.match("KO-R2-M1")).status).toBe("completed");
  });

  it("asks first, then clears and refills every affected match", async () => {
    const cup = await playedCup();
    await expect(cup.correct("KO-R1-M1", goals(0, 1))).rejects.toMatchObject({
      code: "confirm",
      details: [
        "Final: Player 01 v Player 02",
        "Third-place match: Player 04 v Player 03",
      ],
    });
    // Nothing was saved by the refused attempt.
    expect((await cup.match("KO-R1-M1")).result?.outcome).toBe("a");

    await cup.correct("KO-R1-M1", goals(0, 1), true);
    expect(await cup.sides("KO-R2-M1")).toEqual([4, 2]);
    expect(await cup.sides("KO-3RD")).toEqual([1, 3]);
    expect((await cup.match("KO-R2-M1")).score).toBeNull();
    const final = await cup.match("KO-R2-M1");
    const cleared = await Audits.findOne({
      matchId: toId(final.id),
      action: "match.cleared",
    }).lean();
    expect(cleared!.before).toMatchObject({ score: goals(2, 0) });
  });

  it("withdraws final results when a match is reopened", async () => {
    const cup = await playedCup();
    await confirmResults(admin, { competitionId: cup.id });
    expect((await Competitions.findById(cup.id).lean())!.placements).toEqual(
      expect.arrayContaining([expect.objectContaining({ place: 1 })]),
    );
    await reopenMatch(admin, target(await cup.match("KO-R2-M1")));
    expect(await Competitions.findById(cup.id).lean()).toMatchObject({
      status: "live",
      placements: [],
      confirmedAt: null,
    });
  });

  it("can put back a result that was reset by accident", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    await cup.finalize("KO-R1-M1", goals(3, 2));
    await resetMatch(admin, target(await cup.match("KO-R1-M1")));
    expect(await cup.sides("KO-R2-M1")).toEqual([null, null]);

    const match = await cup.match("KO-R1-M1");
    const audit = await Audits.findOne({
      matchId: toId(match.id),
      action: "match.reset",
    }).lean();
    await restoreMatch(admin, {
      auditId: String(audit!._id),
      confirmed: false,
    });
    expect((await cup.match("KO-R1-M1")).score).toEqual(goals(3, 2));
    expect(await cup.sides("KO-R2-M1")).toEqual([1, null]);
  });

  it("does not put a score back after the two players changed sides", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    await cup.finalize("KO-R1-M1", goals(3, 2));
    await resetMatch(admin, target(await cup.match("KO-R1-M1")));
    const match = await cup.match("KO-R1-M1");
    await swapPlayers(admin, {
      ...target(match),
      side: "a",
      other: { matchId: match.id, side: "b" },
    });
    expect(await cup.sides("KO-R1-M1")).toEqual([4, 1]);
    const audit = await Audits.findOne({ action: "match.reset" })
      .sort({ _id: -1 })
      .lean();
    await expect(
      restoreMatch(admin, { auditId: String(audit!._id), confirmed: false }),
    ).rejects.toThrow(/players of this match have changed/);
    expect(await cup.sides("KO-R2-M1")).toEqual([null, null]);
  });
});

describe("Groups", () => {
  it("fills the knockout and lets an organiser settle a complete tie", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "groups_knockout", 8, {
      groupCount: 2,
    });
    let ties: { key: string; entryIds: string[] }[] = [];
    for (const match of await cup.all())
      if (match.stage === "group")
        ({ ties } = await cup.finalize(match.key, goals(1, 1)));
    expect(ties.map((tie) => tie.key)).toEqual(["group:A", "group:B"]);

    for (const tie of ties)
      await decideTie(admin, {
        competitionId: cup.id,
        key: tie.key,
        entryIds: tie.entryIds,
        confirmed: false,
      });
    const semis = [await cup.sides("KO-R1-M1"), await cup.sides("KO-R1-M2")];
    expect(semis.flat().every((seed) => seed !== null)).toBe(true);

    // A mistake can be put right, with a warning once a semi-final has a score.
    await cup.finalize("KO-R1-M1", goals(1, 0));
    const redo = (confirmed: boolean) =>
      decideTie(admin, {
        competitionId: cup.id,
        key: "group:A",
        entryIds: ties[0]!.entryIds.toReversed(),
        confirmed,
      });
    await expect(redo(false)).rejects.toMatchObject({ code: "confirm" });
    await redo(true);
    expect(await cup.sides("KO-R1-M1")).not.toEqual(semis[0]);
    expect((await cup.match("KO-R1-M1")).score).toBeNull();
    // Someone who is not in the tie cannot be added to it.
    await expect(
      decideTie(admin, {
        competitionId: cup.id,
        key: "group:A",
        entryIds: [ties[0]!.entryIds[0]!, ties[1]!.entryIds[0]!],
        confirmed: false,
      }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("Arranging groups", () => {
  const structure = { groupCount: 2, qualifiersPerGroup: 1 };
  const groupsOf = async (id: string) => {
    const entries = await Entries.find({ competitionId: toId(id) })
      .sort({ seed: 1 })
      .lean();
    return [...new Set(entries.map((entry) => entry.group!))]
      .toSorted()
      .map((group) =>
        entries
          .filter((entry) => entry.group === group)
          .map((entry) => String(entry._id)),
      );
  };

  it("uses the groups an organiser made before the draw", async () => {
    const eventId = await newEvent();
    const { id } = await createCompetition(
      admin,
      competitionInput(eventId, "chess", "groups_knockout", structure),
    );
    await addEntries(admin, {
      competitionId: id,
      participantIds: await newPeople(eventId, 5),
    });
    const ids = (await Entries.find({ competitionId: toId(id) }).lean()).map(
      (entry) => String(entry._id),
    );
    const groups = [
      [ids[4]!, ids[0]!, ids[2]!],
      [ids[3]!, ids[1]!],
    ];
    await arrangeGroups(admin, { competitionId: id, groups });
    expect(await groupsOf(id)).toEqual(groups);
    // Nobody outside sees groups before the draw.
    const [view] = await loadCompetitions(eventId, false);
    expect(view!.tables).toEqual([]);

    await makeDraw(admin, { competitionId: id, method: "seeded" });
    expect(await groupsOf(id)).toEqual(groups);
    const matches = await Matches.find({
      competitionId: toId(id),
      stage: "group",
    }).lean();
    expect(matches.filter((match) => match.group === "A")).toHaveLength(3);
    expect(matches.filter((match) => match.group === "B")).toHaveLength(1);
  });

  it("makes the matches again after the draw and keeps their times", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(
      eventId,
      "table-tennis",
      "groups_knockout",
      8,
      structure,
    );
    await fillSchedule(admin, {
      competitionId: cup.id,
      start: "2026-12-30T10:00",
      minutes: 15,
      venues: ["Table 1"],
    });
    const before = await cup.match("GA-R1-M1");
    const [a, b] = await groupsOf(cup.id);
    const moved = [a!.slice(1), [...b!, a![0]!]];
    await arrangeGroups(admin, { competitionId: cup.id, groups: moved });
    expect(await groupsOf(cup.id)).toEqual(moved);
    const after = await cup.match("GA-R1-M1");
    expect(after).toMatchObject({
      id: before.id,
      venue: "Table 1",
      scheduledAt: before.scheduledAt,
    });
    const played = (await cup.all()).filter((match) => match.group === "A");
    expect(played).toHaveLength(3);
    expect(
      played.flatMap((match) => match.sides.map((side) => side.entryId)),
    ).not.toContain(a![0]);

    // Another number of groups changes the knockout too.
    const four = [a!.slice(0, 2), a!.slice(2), b!.slice(0, 2), b!.slice(2)];
    await arrangeGroups(admin, { competitionId: cup.id, groups: four });
    const stored = await Competitions.findById(cup.id).lean();
    expect(stored!.structure.groupCount).toBe(4);
    expect((await cup.match("KO-R2-M1")).stage).toBe("knockout");
    await expect(
      arrangeGroups(admin, {
        competitionId: cup.id,
        groups: [a!, b!.slice(1), [b![0]!]],
      }),
    ).rejects.toThrow(/Group C needs at least two/);
    expect(await groupsOf(cup.id)).toEqual(four);
  });

  it("is closed to others, to wrong lists and once play has started", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(
      eventId,
      "fifa",
      "groups_knockout",
      4,
      structure,
    );
    const groups = await groupsOf(cup.id);
    const send = (user = admin, list = groups) =>
      arrangeGroups(user, { competitionId: cup.id, groups: list });
    for (const user of [
      makeUser({ role: "scorekeeper", competitionIds: [cup.id] }),
      makeUser({ role: "viewer" }),
      makeUser({ role: "event_admin", eventIds: [await newEvent()] }),
    ])
      await expect(send(user)).rejects.toMatchObject({ code: "forbidden" });
    await send(makeUser({ role: "event_admin", eventIds: [eventId] }));
    await expect(send(admin, [groups[0]!])).rejects.toThrow(/entries changed/);
    await expect(
      send(admin, [groups[0]!, [...groups[1]!, groups[0]![0]!]]),
    ).rejects.toThrow(/entries changed/);

    await cup.finalize("GA-R1-M1", goals(1, 0));
    await expect(send()).rejects.toThrow(/once a match has started/);
  });
});

describe("Double elimination", () => {
  const structure = { elimination: "double" as const };

  it("adds and removes the second match of the final", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "knockout", 3, structure);
    await cup.finalize("KO-U1-M2", goals(1, 0)); // 2 beats 3
    await cup.finalize("KO-U2-M1", goals(1, 0)); // 1 beats 2
    expect((await cup.sides("KO-L1-M1")).toSorted()).toEqual([2, 3]);
    const [first] = await cup.sides("KO-L1-M1");
    await cup.finalize("KO-L1-M1", first === 2 ? goals(1, 0) : goals(0, 1));
    expect(await cup.sides("KO-F1")).toEqual([1, 2]);

    await cup.finalize("KO-F1", goals(0, 1));
    expect(await cup.sides("KO-F2")).toEqual([1, 2]);
    await expect(
      confirmResults(admin, { competitionId: cup.id }),
    ).rejects.toThrow();
    await cup.finalize("KO-F2", goals(0, 1));

    // Match 1 went to the other player after all.
    await expect(cup.correct("KO-F1", goals(1, 0))).rejects.toMatchObject({
      code: "confirm",
      details: [expect.stringContaining("Final, match 2")],
    });
    await cup.correct("KO-F1", goals(1, 0), true);
    await expect(cup.match("KO-F2")).rejects.toThrow(/No match/);
    await confirmResults(admin, { competitionId: cup.id });
    const { placements } = (await Competitions.findById(cup.id).lean())!;
    const seeds = new Map(
      (await Entries.find({ competitionId: toId(cup.id) }).lean()).map(
        (entry) => [String(entry._id), entry.seed],
      ),
    );
    expect(placements.map((row) => seeds.get(row.entryId))).toEqual([1, 2, 3]);
  });

  it("plans chess in the order of the match numbers", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "chess", "groups_knockout", 12, {
      ...structure,
      groupCount: 6,
      autoGroups: false,
    });
    const matches = await cup.all();
    const numbers = matchNumbers("chess", matches);
    expect(numbers.size).toBe(22);
    const times = matches
      .filter((match) => numbers.has(match.key))
      .sort((x, y) => numbers.get(x.key)! - numbers.get(y.key)!)
      .map((match) => +match.scheduledAt!);
    expect(times.every(Boolean)).toBe(true);
    expect(times).toEqual(times.toSorted((x, y) => x - y));
    // 13 and 14 are over when 15 starts.
    expect(times[14]).toBeGreaterThan(times[13]!);
  });

  it("is refused for sports without it", async () => {
    const eventId = await newEvent();
    for (const sport of ["nfs", "darts"] as const)
      await expect(
        createCompetition(
          admin,
          competitionInput(eventId, sport, "knockout", structure),
        ),
      ).rejects.toThrow(/no double elimination/);
  });

  it("still lets a drawn competition from before be renamed", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "knockout", 4);
    await Competitions.updateOne(
      { _id: toId(cup.id) },
      { $unset: { "structure.elimination": 1 } },
    );
    const {
      eventId: _,
      sport: __,
      ...input
    } = competitionInput(eventId, "fifa", "knockout");
    await updateCompetition(admin, {
      ...input,
      competitionId: cup.id,
      name: "Renamed",
    });
    expect((await Competitions.findById(cup.id).lean())!.name).toBe("Renamed");
  });
});

describe("Automatic plans", () => {
  const clock = async (cup: TestCompetition) =>
    Object.fromEntries(
      (await cup.all()).map((match) => [
        match.key,
        match.scheduledAt &&
          `${match.scheduledAt.toISOString().slice(0, 16)} ${match.venue}`.trim(),
      ]),
    );
  const draw = async (
    eventId: string,
    participantIds: string[],
    more: Partial<ReturnType<typeof competitionInput>>,
  ) => {
    const input = {
      ...competitionInput(eventId, "table-tennis", "round_robin"),
      ...more,
    };
    const { id } = await createCompetition(admin, input);
    await addEntries(admin, { competitionId: id, participantIds });
    await makeDraw(admin, { competitionId: id, method: "seeded" });
    return { cup: new TestCompetition(id), input };
  };

  it("times a round robin with the draw and again when the settings change", async () => {
    const eventId = await newEvent();
    const { cup, input } = await draw(eventId, await newPeople(eventId, 4), {
      venue: "Table 1, Table 2",
    });
    // 10:00 in Dhaka on the day of the event.
    expect(await clock(cup)).toEqual({
      "GA-R1-M1": "2026-12-30T04:00 Table 1",
      "GA-R1-M2": "2026-12-30T04:00 Table 2",
      "GA-R2-M1": "2026-12-30T04:15 Table 1",
      "GA-R2-M2": "2026-12-30T04:15 Table 2",
      "GA-R3-M1": "2026-12-30T04:30 Table 1",
      "GA-R3-M2": "2026-12-30T04:30 Table 2",
    });
    const { eventId: _, sport: __, ...settings } = input;
    const change = (more: object) =>
      updateCompetition(admin, { ...settings, competitionId: cup.id, ...more });
    await change({ startsAt: "2026-12-30T14:00", matchMinutes: 20 });
    const times = await clock(cup);
    expect(times["GA-R1-M1"]).toBe("2026-12-30T08:00 Table 1");
    expect(times["GA-R2-M1"]).toBe("2026-12-30T08:20 Table 1");

    // A time set by hand stays when something else is saved.
    await scheduleMatch(admin, {
      matchId: (await cup.match("GA-R3-M1")).id,
      scheduledAt: "2026-12-30T18:00",
      venue: "Lounge",
    });
    await change({
      startsAt: "2026-12-30T14:00",
      matchMinutes: 20,
      name: "New name",
    });
    expect((await clock(cup))["GA-R3-M1"]).toBe("2026-12-30T12:00 Lounge");
  });

  it("keeps people and tables apart from other competitions", async () => {
    const eventId = await newEvent();
    const people = await newPeople(eventId, 4);
    await draw(eventId, people.slice(0, 2), { venue: "Table 1" });
    const { cup } = await draw(eventId, people.slice(1, 3), {
      name: "Second",
      venue: "Table 2",
    });
    expect((await clock(cup))["GA-R1-M1"]).toBe("2026-12-30T04:15 Table 2");
    const { cup: third } = await draw(eventId, people.slice(2, 4), {
      name: "Third",
      venue: "Table 1",
    });
    expect((await clock(third))["GA-R1-M1"]).toBe("2026-12-30T04:30 Table 1");
  });

  it("times the next Swiss round and the second match of a final", async () => {
    const eventId = await newEvent();
    const { cup } = await draw(eventId, await newPeople(eventId, 3), {
      sport: "fifa",
      format: "knockout",
      rules: sports.fifa.defaultRules as object,
      structure: competitionInput(eventId, "fifa", "knockout", {
        elimination: "double",
      }).structure,
    });
    // A bye takes no time.
    expect((await clock(cup))["KO-U1-M1"]).toBeNull();
    for (const key of ["KO-U1-M2", "KO-U2-M1", "KO-L1-M1"])
      await cup.finalize(key, goals(1, 0));
    await cup.finalize("KO-F1", goals(0, 1));
    const [first, second] = [
      await cup.match("KO-F1"),
      await cup.match("KO-F2"),
    ];
    expect(+second.scheduledAt!).toBeGreaterThanOrEqual(
      +first.scheduledAt! + 15 * 60_000,
    );

    const { cup: swiss } = await draw(eventId, await newPeople(eventId, 4), {
      sport: "chess",
      format: "swiss",
      name: "Swiss",
      rules: sports.chess.defaultRules as object,
      structure: competitionInput(eventId, "chess", "swiss", {
        swissRounds: 2,
      }).structure,
    });
    const round = async (number: number) =>
      (await swiss.all()).filter((match) => match.round === number);
    for (const match of await round(1))
      await swiss.finalize(match.key, {
        white: "a",
        result: "white",
        tiebreak: null,
        pgn: "",
        link: "",
      });
    const next = await round(2);
    expect(next).toHaveLength(2);
    expect(next.every((match) => match.scheduledAt)).toBe(true);
  });

  it("fits the number of groups to the entries until it is set by hand", async () => {
    const eventId = await newEvent();
    const structure = {
      ...competitionInput(eventId, "fifa", "groups_knockout").structure,
      autoGroups: true,
    };
    const { id } = await createCompetition(admin, {
      ...competitionInput(eventId, "fifa", "groups_knockout"),
      structure,
    });
    const count = async () =>
      (await Competitions.findById(id).lean())!.structure.groupCount;
    const add = async (number: number) =>
      addEntries(admin, {
        competitionId: id,
        participantIds: await newPeople(eventId, number),
      });
    await add(5);
    expect(await count()).toBe(1);
    await add(7);
    expect(await count()).toBe(4);
    const ids = (await Entries.find({ competitionId: toId(id) }).lean()).map(
      (entry) => String(entry._id),
    );
    await arrangeGroups(admin, {
      competitionId: id,
      groups: [ids.slice(0, 6), ids.slice(6)],
    });
    await add(12);
    expect(await count()).toBe(2);
  });

  it("lets an organiser change who meets after the groups", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "groups_knockout", 8, {
      groupCount: 2,
    });
    const [one, two] = [
      await cup.match("KO-R1-M1"),
      await cup.match("KO-R1-M2"),
    ];
    // Group matches may be under way already.
    await cup.finalize("GA-R1-M1", goals(1, 0));
    const swap = () =>
      swapPlayers(admin, {
        ...target(one),
        side: "b",
        other: { matchId: two.id, side: "b" },
      });
    await swap();
    const after = await cup.match("KO-R1-M1");
    expect(after.sides.map((side) => side.source)).toEqual([
      one.sides[0]!.source,
      two.sides[1]!.source,
    ]);
    const final = await cup.match("KO-R2-M1");
    await expect(
      swapPlayers(admin, {
        ...target(final),
        side: "a",
        other: { matchId: two.id, side: "a" },
      }),
    ).rejects.toThrow(/filled by the draw/);
  });
});

describe("Ranked rounds", () => {
  const structure = {
    cut: { mode: "percent" as const, value: 50 },
    finalSize: 2,
  };
  const darts = async (count = 4) =>
    newCompetition(await newEvent(), "darts", "rounds", count, structure, {
      turns: 1,
    });

  it("lets several people enter scores at once", async () => {
    const cup = await darts(6);
    const match = await cup.match("RD-R1-H1-T1");
    await Promise.all(
      match.field.map((slot, index) =>
        saveEntry(admin, {
          matchId: match.id,
          entryId: slot.entryId,
          version: 0,
          data: { turns: [index * 10], absent: false },
        }),
      ),
    );
    const saved = await cup.match("RD-R1-H1-T1");
    expect(saved.field.every((slot) => slot.version > 0)).toBe(true);
  });

  it("refuses a score from before a reset, and restores only real scores", async () => {
    const cup = await darts();
    const { id: matchId, field } = await cup.match("RD-R1-H1-T1");
    const save = (version: number, turn: number) =>
      saveEntry(admin, {
        matchId,
        entryId: field[0]!.entryId,
        version,
        data: { turns: [turn], absent: false },
      });
    const old = await save(0, 60);
    await resetMatch(admin, target(await cup.match("RD-R1-H1-T1")));
    await save(0, 100);
    await expect(save(old.version, 26)).rejects.toMatchObject({
      code: "conflict",
    });

    const audit = await Audits.findOne({ action: "match.reset" })
      .sort({ _id: -1 })
      .lean();
    await restoreMatch(admin, {
      auditId: String(audit!._id),
      confirmed: false,
    });
    const [first, ...others] = (await cup.match("RD-R1-H1-T1")).field;
    expect(first).toMatchObject({ data: { turns: [60] } });
    // Players without a score are still without one.
    expect(others.every((slot) => slot.version === 0)).toBe(true);
  });

  it("does not close a round while someone has no score", async () => {
    const cup = await darts();
    const match = await cup.match("RD-R1-H1-T1");
    await saveEntry(admin, {
      matchId: match.id,
      entryId: match.field[0]!.entryId,
      version: 0,
      data: { turns: [40], absent: false },
    });
    await expect(cup.finalize("RD-R1-H1-T1", undefined)).rejects.toMatchObject({
      code: "invalid",
      details: expect.arrayContaining(["Player 02 has no score."]),
    });
    expect(await cup.all()).toHaveLength(1);
  });

  it("creates the next round once, with the right people", async () => {
    const cup = await darts();
    const match = await cup.match("RD-R1-H1-T1");
    for (const [index, slot] of match.field.entries())
      await saveEntry(admin, {
        matchId: match.id,
        entryId: slot.entryId,
        version: 0,
        data: { turns: [index], absent: false },
      });
    await cup.finalize("RD-R1-H1-T1", undefined);
    const next = await cup.match("RD-R2-H1-T1");
    expect(next.field.map((slot) => slot.entryId).toSorted()).toEqual(
      match.field
        .slice(2)
        .map((slot) => slot.entryId)
        .toSorted(),
    );
    await expect(cup.finalize("RD-R1-H1-T1", undefined)).rejects.toMatchObject({
      code: "conflict",
    });
    expect(await cup.all()).toHaveLength(2);
  });
});

describe("Entries and groups after the draw", () => {
  const entriesOf = async (id: string) =>
    Entries.find({ competitionId: toId(id) })
      .sort({ seed: 1 })
      .lean();
  const join = async (cup: TestCompetition, eventId: string, more = {}) =>
    addEntries(admin, {
      competitionId: cup.id,
      participantIds: await newPeople(eventId, 1),
      ...more,
    });

  it("keeps the groups when others come in before the draw", async () => {
    const eventId = await newEvent();
    const { id } = await createCompetition(
      admin,
      competitionInput(eventId, "fifa", "groups_knockout", {
        autoGroups: true,
      }),
    );
    const add = async (count: number) =>
      addEntries(admin, {
        competitionId: id,
        participantIds: await newPeople(eventId, count),
      });
    await add(12);
    const count = async () =>
      (await Competitions.findById(id).lean())!.structure.groupCount;
    expect(await count()).toBe(4);
    await add(12);
    const entries = await entriesOf(id);
    expect((await Competitions.findById(id).lean())!.structure.groupCount).toBe(
      4,
    );
    for (const [index, letter] of [..."ABCDDCBAABCD"].entries())
      expect(entries[index]!.group).toBe(letter);
    expect(entries.filter((entry) => entry.group === "A")).toHaveLength(6);
  });

  it("adds and removes a player while groups are played", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "groups_knockout", 8, {
      groupCount: 2,
    });
    await cup.finalize("GA-R1-M1", goals(2, 1));
    const played = await cup.match("GA-R1-M1");
    const times = new Map(
      (await cup.all()).map((match) => [match.key, +match.scheduledAt!]),
    );
    await join(cup, eventId, { group: 0 });
    expect(await cup.match("GA-R1-M1")).toEqual(played);
    const all = await cup.all();
    expect(all.filter((match) => match.group === "A")).toHaveLength(10);
    expect(all.filter((match) => match.group === "B")).toHaveLength(6);
    const inGroups = all.filter((match) => match.stage === "group");
    for (const match of inGroups)
      if (times.has(match.key))
        expect(+match.scheduledAt!).toBe(times.get(match.key));
    // The knockout moves back behind the new matches.
    const first = Math.min(
      ...all
        .filter((match) => match.stage === "knockout")
        .map((match) => +match.scheduledAt!),
    );
    for (const match of inGroups)
      expect(+match.scheduledAt!).toBeLessThan(first);

    // Whoever has a score is only removed after a question.
    const target = {
      competitionId: cup.id,
      entryId: played.sides[0]!.entryId!,
    };
    await expect(removeEntry(admin, target)).rejects.toMatchObject({
      code: "confirm",
      details: [expect.stringContaining("Group A")],
    });
    expect(await entriesOf(cup.id)).toHaveLength(9);
    await removeEntry(admin, { ...target, confirmed: true });
    expect(await entriesOf(cup.id)).toHaveLength(8);
    expect(
      (await cup.all()).filter((match) => match.group === "A"),
    ).toHaveLength(6);
    expect(
      await Audits.countDocuments({
        competitionId: toId(cup.id),
        action: "match.cleared",
      }),
    ).toBe(1);
  });

  it("plans the new matches of a knockout and keeps at least two players", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "table-tennis", "knockout", 2);
    await join(cup, eventId);
    const real = (await cup.all()).filter(
      (match) => !match.sides.some((side) => side.source.type === "bye"),
    );
    expect(real.every((match) => match.scheduledAt)).toBe(true);
    const [first, second] = await entriesOf(cup.id);
    const leave = (entry: typeof first) =>
      removeEntry(admin, {
        competitionId: cup.id,
        entryId: String(entry!._id),
      });
    await leave(first);
    await expect(leave(second)).rejects.toThrow(/At least two entries/);
    expect(await cup.all()).toHaveLength(1);
  });

  it("lists every score that is cleared, also in the knockout", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "groups_knockout", 6, {
      groupCount: 2,
    });
    for (const match of await cup.all())
      if (match.stage === "group") {
        // The better seed wins, so that nobody is level.
        const [a, b] = await cup.sides(match.key);
        await cup.finalize(match.key, a! < b! ? goals(1, 0) : goals(0, 1));
      }
    await cup.finalize("KO-R1-M1", goals(1, 0));
    const winner = (await cup.match("KO-R1-M1")).sides[0]!.entryId!;
    const target = { competitionId: cup.id, entryId: winner };
    const problem = await removeEntry(admin, target).catch((error) => error);
    expect(problem.code).toBe("confirm");
    expect(problem.details.join()).toMatch(/Group A.*Semi-final/);
    await removeEntry(admin, { ...target, confirmed: true });
    const semi = await cup.match("KO-R1-M1");
    expect(semi.status).toBe("scheduled");
    expect(semi.sides[0]!.entryId).not.toBe(winner);
  });

  it("removes a player who was put into the bracket by hand", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "table-tennis", "knockout", 4);
    const ids = (await entriesOf(cup.id)).map((entry) => String(entry._id));
    const match = await cup.match("KO-R1-M1");
    await editMatch(admin, {
      matchId: match.id,
      version: match.version,
      players: [null, ids[2]!],
      keepScore: false,
      confirmed: false,
      scheduledAt: "",
      venue: "",
    });
    expect(await cup.sides("KO-R1-M1")).toEqual([1, 3]);
    await removeEntry(admin, { competitionId: cup.id, entryId: ids[2]! });
    const placed = (await cup.all())
      .filter((row) => row.round === 1)
      .flatMap((row) => row.sides.flatMap((side) => side.entryId ?? []));
    expect(placed.toSorted()).toEqual([ids[0]!, ids[1]!, ids[3]!].toSorted());
  });

  it("plays a late first-round match before the second round", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "knockout", 7);
    await cup.finalize("KO-R1-M2", goals(1, 0));
    await join(cup, eventId);
    const time = async (key: string) => +(await cup.match(key)).scheduledAt!;
    const late = await time("KO-R1-M1");
    expect(late).toBeGreaterThan(await time("KO-R1-M4"));
    for (const key of ["KO-R2-M1", "KO-R2-M2", "KO-R3-M1"])
      expect(await time(key)).toBeGreaterThan(late);
  });

  it("refuses to make a group too small, and others to change anything", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "groups_knockout", 4, {
      groupCount: 2,
    });
    const entryId = String((await entriesOf(cup.id))[0]!._id);
    const target = { competitionId: cup.id, entryId };
    await expect(removeEntry(admin, target)).rejects.toThrow(/at least two/);
    await expect(
      removeEntry({ ...admin, role: "scorekeeper" }, target),
    ).rejects.toThrow();
    expect(await entriesOf(cup.id)).toHaveLength(4);
    expect(await cup.all()).toHaveLength(6);
  });

  it("deletes a group of a drawn race and plans the later rounds for less", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "nfs", "rounds", 9, {
      cut: { mode: "groups", groups: [6, 4, 2], size: 4, through: 2 },
      cutTies: "decider",
    }).catch((error) => error);
    // Six groups of nine players are too many for the draw.
    expect(cup).toBeInstanceOf(Error);
    const race = await newCompetition(eventId, "nfs", "rounds", 12, {
      cut: { mode: "groups", groups: [6, 4, 2], size: 4, through: 2 },
      cutTies: "decider",
    });
    const ids = (await entriesOf(race.id)).map((entry) => String(entry._id));
    await arrangeGroups(admin, {
      competitionId: race.id,
      groups: [0, 1, 2, 3, 4].map((group) =>
        ids.filter((_, index) => index % 5 === group),
      ),
    });
    expect((await race.all()).map((match) => match.group)).toEqual([
      ..."ABCDE",
    ]);
    const { structure } = (await Competitions.findById(race.id).lean())!;
    expect(structure.cut).toMatchObject({ groups: [5, 3, 2] });
    await join(race, eventId);
    expect((await race.all()).flatMap((match) => match.field)).toHaveLength(13);
  });
});

describe("Groups and a final", () => {
  const structure = {
    cut: {
      mode: "groups" as const,
      groups: [3, 2],
      size: 3,
      through: 2,
    },
    cutTies: "decider" as const,
  };
  const newRace = async (eventId: string) =>
    (
      await createCompetition(
        admin,
        competitionInput(eventId, "nfs", "rounds", structure),
      )
    ).id;
  const byGroup = async (id: string) => {
    const entries = await Entries.find({ competitionId: toId(id) })
      .sort({ seed: 1 })
      .lean();
    return ["A", "B", "C"].map((group) =>
      entries
        .filter((entry) => entry.group === group)
        .map((entry) => String(entry._id)),
    );
  };
  /** Nine drivers, put into their groups by hand, and the draw. */
  async function drawnRace() {
    const eventId = await newEvent();
    const id = await newRace(eventId);
    const people = await newPeople(eventId, 9);
    for (const group of [2, 0, 1])
      await addEntries(admin, {
        competitionId: id,
        participantIds: people.slice(group * 3, group * 3 + 3),
        group,
      });
    await makeDraw(admin, { competitionId: id, method: "seeded" });
    return { id, eventId, people, cup: new TestCompetition(id) };
  }
  const drive = async (cup: TestCompetition, round: number) => {
    for (const match of (await cup.all()).filter((m) => m.round === round)) {
      for (const [index, slot] of match.field.entries())
        await saveEntry(admin, {
          matchId: match.id,
          entryId: slot.entryId,
          version: slot.version,
          data: {
            status: "finished",
            timeMs: 60_000 + index,
            penaltyMs: 0,
            bestLapMs: null,
            vehicle: "",
          },
        });
      await cup.finalize(match.key, undefined);
    }
  };

  it("fills each group by hand, up to its size", async () => {
    const eventId = await newEvent();
    const id = await newRace(eventId);
    const people = await newPeople(eventId, 9);
    const add = (group: number, from: number, to: number) =>
      addEntries(admin, {
        competitionId: id,
        participantIds: people.slice(from, to),
        group,
      });
    await add(1, 0, 2);
    await expect(add(1, 2, 4)).rejects.toThrow(/Group B has room for 1 more/);
    await add(1, 2, 3);
    await expect(add(1, 3, 4)).rejects.toThrow(/Group B is full/);
    await expect(add(3, 3, 4)).rejects.toThrow(/no longer there/);
    expect((await byGroup(id)).map((group) => group.length)).toEqual([0, 3, 0]);
    await expect(
      makeDraw(admin, { competitionId: id, method: "seeded" }),
    ).rejects.toThrow(/Group A needs at least two/);

    // Saving other settings leaves the groups alone.
    const {
      eventId: _,
      sport: __,
      ...input
    } = competitionInput(eventId, "nfs", "rounds", {
      ...structure,
      autoGroups: true,
      cut: { ...structure.cut, size: 4 },
    });
    await updateCompetition(admin, { competitionId: id, ...input });
    expect((await byGroup(id))[1]).toHaveLength(3);
    await add(1, 3, 4);
    expect((await byGroup(id))[1]).toHaveLength(4);
  });

  it("plans every round and keeps the groups when the draw is cleared", async () => {
    const { id, eventId, cup } = await drawnRace();
    const groups = await byGroup(id);
    const fields = async (round: number) =>
      (await cup.all())
        .filter((match) => match.round === round)
        .map((match) => match.field.map((slot) => slot.entryId));
    expect(await fields(1)).toEqual(groups);
    await drive(cup, 1);
    const second = (await cup.all()).filter((match) => match.round === 2);
    expect(second.map((match) => match.field.length)).toEqual([3, 3]);
    expect(second.every((match) => match.scheduledAt)).toBe(true);

    const [view] = await loadCompetitions(eventId, false);
    expect(view!.tables).toEqual([]);
    expect(view!.matches.map((match) => match.label)).toEqual([
      "Group A, round 1",
      "Group B, round 1",
      "Group C, round 1",
      "Group A, round 2",
      "Group B, round 2",
    ]);
    await drive(cup, 2);
    expect(await fields(3)).toEqual([expect.any(Array)]);
    expect((await fields(3))[0]).toHaveLength(4);
    await drive(cup, 3);
    await confirmResults(admin, { competitionId: id });
    const stored = await Competitions.findById(id).lean();
    expect(stored!.placements.map((row) => row.place)).toEqual([
      1, 2, 3, 4, 5, 5, 7, 7, 7,
    ]);

    await clearDraw(admin, {
      competitionId: id,
      confirmName: "Need for Speed cup",
    });
    expect(await byGroup(id)).toEqual(groups);
  });

  it("lets an organiser swap drivers until the round has a result", async () => {
    const { id, cup } = await drawnRace();
    const fields = async (round: number) =>
      (await cup.all())
        .filter((match) => match.round === round)
        .map((match) => match.field.map((slot) => slot.entryId));
    const swapped = ([a, b, ...rest]: string[][]) => [
      [b![0]!, ...a!.slice(1)],
      [a![0]!, ...b!.slice(1)],
      ...rest,
    ];
    const send = (round: number, groups: string[][]) =>
      arrangeGroups(admin, { competitionId: id, round, groups });

    const first = swapped(await fields(1));
    await send(1, first);
    expect(await fields(1)).toEqual(first);
    expect(await byGroup(id)).toEqual(first);
    const [a, b, c] = first;
    await expect(send(1, [[...a!, b![0]!], b!.slice(1), c!])).rejects.toThrow(
      /from 2 to 3/,
    );
    await expect(send(1, [a!, b!, a!])).rejects.toThrow(/groups changed/);
    await expect(send(2, [a!, b!])).rejects.toThrow(/groups changed/);

    await drive(cup, 1);
    await expect(send(1, first)).rejects.toThrow(/cannot change/);
    const second = swapped(await fields(2));
    await send(2, second);
    expect(await fields(2)).toEqual(second);
    // The groups of round 1 are history, and a later save changes nothing.
    expect(await byGroup(id)).toEqual(first);
    await drive(cup, 2);
    expect(await fields(2)).toEqual(second);
  });

  it("works for darts as well", async () => {
    const eventId = await newEvent();
    const { id } = await createCompetition(
      admin,
      competitionInput(eventId, "darts", "rounds", structure, { turns: 1 }),
    );
    const people = await newPeople(eventId, 9);
    for (const group of [0, 1, 2])
      await addEntries(admin, {
        competitionId: id,
        participantIds: people.slice(group * 3, group * 3 + 3),
        group,
      });
    await makeDraw(admin, { competitionId: id, method: "seeded" });
    const cup = new TestCompetition(id);
    for (const match of await cup.all()) {
      for (const [index, slot] of match.field.entries())
        await saveEntry(admin, {
          matchId: match.id,
          entryId: slot.entryId,
          version: 0,
          data: { turns: [100 - index], absent: false },
        });
      await cup.finalize(match.key, undefined);
    }
    const next = (await cup.all()).filter((match) => match.round === 2);
    expect(next.map((match) => match.field.length)).toEqual([3, 3]);
  });
});

describe("Editing the bracket", () => {
  const four = async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "fifa", "knockout", 4);
    const ids = new Map(
      (await Entries.find({ competitionId: toId(cup.id) }).lean()).map(
        (entry) => [entry.seed, String(entry._id)],
      ),
    );
    const edit = async (
      key: string,
      players: [number | null, number | null],
      more: { keepScore?: boolean; confirmed?: boolean } = {},
    ) =>
      editMatch(admin, {
        ...target(await cup.match(key)),
        players: players.map((seed) => seed && ids.get(seed)!) as [
          string | null,
          string | null,
        ],
        keepScore: false,
        confirmed: false,
        scheduledAt: "2026-12-30T15:30",
        venue: "Console 9",
        ...more,
      });
    return { cup, ids, edit };
  };

  it("changes players, time and place, and swaps within the round", async () => {
    const { cup, edit } = await four();
    expect(await cup.sides("KO-R1-M1")).toEqual([1, 4]);
    expect(await cup.sides("KO-R1-M2")).toEqual([2, 3]);
    await edit("KO-R1-M1", [null, 3]);
    expect(await cup.sides("KO-R1-M1")).toEqual([1, 3]);
    expect(await cup.sides("KO-R1-M2")).toEqual([2, 4]);
    const match = await cup.match("KO-R1-M1");
    expect(match.venue).toBe("Console 9");
    expect(match.scheduledAt).toEqual(new Date("2026-12-30T09:30:00Z"));
    // Back to the draw, for both.
    await edit("KO-R1-M1", [null, 4]);
    expect(await cup.sides("KO-R1-M2")).toEqual([2, 3]);
    expect((await cup.match("KO-R1-M1")).sides[1]).not.toHaveProperty("fixed");

    // Following the results again in one match does the same in the other.
    await edit("KO-R1-M1", [null, 3]);
    await edit("KO-R1-M1", [null, null]);
    expect(await cup.sides("KO-R1-M1")).toEqual([1, 4]);
    expect(await cup.sides("KO-R1-M2")).toEqual([2, 3]);

    await edit("KO-R1-M1", [4, null]);
    expect(await cup.sides("KO-R1-M1")).toEqual([4, 1]);
  });

  it("keeps a chosen player until the results agree", async () => {
    const { cup, edit } = await four();
    await cup.finalize("KO-R1-M1", goals(1, 0));
    await cup.finalize("KO-R1-M2", goals(1, 0));
    expect(await cup.sides("KO-R2-M1")).toEqual([1, 2]);
    await edit("KO-R2-M1", [4, null]);
    // Another save does not undo it.
    await scheduleMatch(admin, {
      matchId: (await cup.match("KO-R2-M1")).id,
      scheduledAt: "",
      venue: "",
    });
    expect(await cup.sides("KO-R2-M1")).toEqual([4, 2]);
    await cup.correct("KO-R1-M1", goals(0, 1));
    expect((await cup.match("KO-R2-M1")).sides[0]).not.toHaveProperty("fixed");
    await cup.correct("KO-R1-M1", goals(1, 0));
    expect(await cup.sides("KO-R2-M1")).toEqual([1, 2]);
    // By hand and by the results the same player: the results count.
    await edit("KO-R2-M1", [4, null]);
    await edit("KO-R2-M1", [null, null]);
    expect(await cup.sides("KO-R2-M1")).toEqual([1, 2]);
  });

  it("keeps or clears the score, and asks before it clears", async () => {
    const { cup, edit } = await four();
    await cup.finalize("KO-R1-M1", goals(2, 0));
    await expect(edit("KO-R1-M1", [4, null])).rejects.toMatchObject({
      code: "confirm",
    });
    await edit("KO-R1-M1", [4, null], { keepScore: true });
    // The same score, so the other one is through.
    expect(await cup.sides("KO-R1-M1")).toEqual([4, 1]);
    expect((await cup.match("KO-R1-M1")).status).toBe("completed");
    expect(await cup.sides("KO-R2-M1")).toEqual([4, null]);
    await edit("KO-R1-M1", [null, null], { confirmed: true });
    expect((await cup.match("KO-R1-M1")).score).toBeNull();
    expect(await cup.sides("KO-R2-M1")).toEqual([null, null]);
  });

  it("swaps with someone who has a bye in the same round", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "chess", "knockout", 3, {
      elimination: "double",
    });
    expect(await cup.sides("KO-U1-M1")).toEqual([1, null]);
    const first = String(
      (await Entries.findOne({ competitionId: toId(cup.id), seed: 1 }).lean())!
        ._id,
    );
    await editMatch(admin, {
      ...target(await cup.match("KO-U1-M2")),
      players: [first, null],
      keepScore: false,
      scheduledAt: "",
      venue: "",
    });
    expect(await cup.sides("KO-U1-M2")).toEqual([1, 3]);
    expect(await cup.sides("KO-U1-M1")).toEqual([2, null]);
    // The bye is through to the next round, and nobody plays twice.
    expect(await cup.sides("KO-U2-M1")).toEqual([2, null]);
  });

  it("refuses what cannot be", async () => {
    const { cup, edit } = await four();
    const match = await cup.match("KO-R1-M1");
    const other = await four();
    const input = {
      ...target(match),
      players: [other.ids.get(1)!, null] as [string, null],
      keepScore: false,
      confirmed: false,
      scheduledAt: "",
      venue: "",
    };
    await expect(editMatch(admin, input)).rejects.toThrow(
      /from this competition/,
    );
    await expect(
      editMatch(admin, { ...input, version: match.version + 1 }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      editMatch(await makeUser({ role: "scorekeeper" }), {
        ...input,
        players: [null, null],
      }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await expect(edit("KO-R1-M1", [3, 3])).rejects.toThrow(/two different/);
    // 3 still has a semi-final to play.
    await expect(edit("KO-R2-M1", [3, null])).rejects.toMatchObject({
      code: "conflict",
      details: [expect.stringContaining("Semi-final")],
    });
  });
});

describe("Draws by hand", () => {
  const entered = async (
    sport: "fifa" | "chess",
    format: "knockout" | "swiss" | "groups_knockout",
    count: number,
    structure: Parameters<typeof competitionInput>[3] = {},
  ) => {
    const eventId = await newEvent();
    const { id } = await createCompetition(
      admin,
      competitionInput(eventId, sport, format, structure),
    );
    const people = await newPeople(eventId, count);
    if (format !== "groups_knockout")
      await addEntries(admin, { competitionId: id, participantIds: people });
    const ids = (
      await Entries.find({ competitionId: toId(id) })
        .sort({ seed: 1 })
        .lean()
    ).map((entry) => String(entry._id));
    return { id, eventId, people, ids, cup: new TestCompetition(id) };
  };

  it.each(["single", "double"] as const)(
    "starts a %s elimination with the chosen pairs and byes",
    async (elimination) => {
      const { id, ids, cup } = await entered("fifa", "knockout", 6, {
        elimination,
      });
      const [a, b, c, d, e, f] = ids as [
        string,
        string,
        string,
        string,
        string,
        string,
      ];
      const draw = (pairs: [string | null, string | null][]) =>
        makeDraw(admin, { competitionId: id, method: "manual", pairs });
      await expect(
        draw([
          [a, b],
          [c, d],
          [e, f],
          [null, null],
        ]),
      ).rejects.toThrow(/at least one player/);
      await expect(
        draw([
          [a, b],
          [c, d],
          [e, null],
          [a, null],
        ]),
      ).rejects.toThrow(/exactly one place/);
      await expect(
        draw([
          [a, b],
          [c, d],
          [e, f],
        ]),
      ).rejects.toThrow(/exactly one place/);
      expect(await cup.all()).toEqual([]);

      await draw([
        [f, a],
        [null, c],
        [b, null],
        [d, e],
      ]);
      const prefix = elimination === "single" ? "KO-R" : "KO-U";
      expect(await cup.sides(`${prefix}1-M1`)).toEqual([6, 1]);
      expect(await cup.sides(`${prefix}1-M4`)).toEqual([4, 5]);
      // Both byes are through already.
      expect(await cup.sides(`${prefix}2-M1`)).toEqual([null, 3]);
      expect(await cup.sides(`${prefix}2-M2`)).toEqual([2, null]);
      expect((await cup.match(`${prefix}1-M1`)).scheduledAt).not.toBeNull();

      // It can be played to the end.
      for (let guard = 0; guard < 20; guard++) {
        const next = (await cup.all()).find(
          (match) =>
            match.status !== "completed" &&
            match.sides.every((side) => side.entryId),
        );
        if (!next) break;
        await cup.finalize(next.key, goals(1, 0));
      }
      expect(
        (await cup.all()).every((match) => match.status === "completed"),
      ).toBe(true);
    },
  );

  it("keeps the pairs of the first Swiss round", async () => {
    const { id, ids, cup } = await entered("chess", "swiss", 5, {
      swissRounds: 2,
    });
    await makeDraw(admin, {
      competitionId: id,
      method: "manual",
      pairs: [
        [ids[1]!, ids[0]!],
        [null, ids[2]!],
        [ids[3]!, ids[4]!],
      ],
    });
    const first = async () =>
      (await cup.all())
        .filter((match) => match.round === 1)
        .map((match) => match.sides.map((side) => side.entryId));
    const wanted = [
      [ids[1], ids[0]],
      [ids[3], ids[4]],
      [ids[2], null],
    ];
    expect(await first()).toEqual(wanted);
    // Saving anything else does not pair them again.
    await scheduleMatch(admin, {
      matchId: (await cup.match("SW-R1-M1")).id,
      scheduledAt: "2026-12-30T18:00",
      venue: "Library",
    });
    expect(await first()).toEqual(wanted);
    for (const key of ["SW-R1-M1", "SW-R1-M2"])
      await cup.finalize(key, {
        white: "a",
        result: "white",
        tiebreak: null,
        pgn: "",
        link: "",
      });
    expect(await first()).toEqual(wanted);
    const second = (await cup.all()).filter((match) => match.round === 2);
    expect(second).toHaveLength(3);
    // Nobody has a second bye.
    expect(second.at(-1)!.sides[0]!.entryId).not.toBe(ids[2]);
  });

  it("fills groups one by one and keeps them when the draw is cleared", async () => {
    const { id, people, cup } = await entered("fifa", "groups_knockout", 7, {
      groupCount: 2,
      autoGroups: true,
    });
    const add = (group: number, from: number, to: number) =>
      addEntries(admin, {
        competitionId: id,
        participantIds: people.slice(from, to),
        group,
      });
    await add(1, 0, 4);
    await add(0, 4, 7);
    await expect(add(2, 0, 1)).rejects.toThrow();
    const letters = async () =>
      (
        await Entries.find({ competitionId: toId(id) })
          .sort({ _id: 1 })
          .lean()
      )
        .map((entry) => entry.group)
        .join("");
    expect(await letters()).toBe("BBBBAAA");
    const stored = await Competitions.findById(id).lean();
    expect(stored!.structure).toMatchObject({
      groupCount: 2,
      autoGroups: false,
    });
    await makeDraw(admin, { competitionId: id, method: "seeded" });
    expect(
      (await cup.all()).filter((match) => match.group === "B"),
    ).toHaveLength(6);
    await clearDraw(admin, { competitionId: id, confirmName: "FIFA cup" });
    expect(await letters()).toBe("BBBBAAA");
  });

  it("does not pair by hand where everyone meets anyway", async () => {
    const eventId = await newEvent();
    const { id } = await createCompetition(
      admin,
      competitionInput(eventId, "fifa", "round_robin"),
    );
    await addEntries(admin, {
      competitionId: id,
      participantIds: await newPeople(eventId, 4),
    });
    await expect(
      makeDraw(admin, { competitionId: id, method: "manual", pairs: [] }),
    ).rejects.toThrow(/nobody is paired/);
  });
});

describe("Setting up", () => {
  it("does not register the same person twice", async () => {
    const eventId = await newEvent();
    const { createCompetition, addEntries } =
      await import("@/server/competitions");
    const { newPeople } = await import("../helpers/db");
    const { id } = await createCompetition(
      admin,
      competitionInput(eventId, "chess", "knockout"),
    );
    const participantIds = await newPeople(eventId, 3);
    await addEntries(admin, { competitionId: id, participantIds });
    await expect(
      addEntries(admin, {
        competitionId: id,
        participantIds: participantIds.slice(0, 1),
      }),
    ).rejects.toThrow(/already registered/);
    expect(await Entries.countDocuments({ competitionId: id })).toBe(3);
  });

  it("locks the format after the draw and the rules after the first score", async () => {
    const eventId = await newEvent();
    const cup = await newCompetition(eventId, "table-tennis", "knockout", 4);
    const {
      eventId: _,
      sport: __,
      ...input
    } = competitionInput(
      eventId,
      "table-tennis",
      "knockout",
      {},
      { bestOf: 5 },
    );
    const change = (rest: object = {}) =>
      updateCompetition(admin, { competitionId: cup.id, ...input, ...rest });
    await change();
    await expect(change({ format: "round_robin" })).rejects.toThrow(
      /Clear the draw/,
    );
    await startMatch(admin, target(await cup.match("KO-R1-M1")));
    await expect(
      change({ rules: { ...input.rules, bestOf: 7 } }),
    ).rejects.toThrow(/cannot change/);
  });

  it("clears a draw only when the name is typed", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    await expect(
      clearDraw(admin, { competitionId: cup.id, confirmName: "yes" }),
    ).rejects.toThrow(/exactly/);
    await clearDraw(admin, { competitionId: cup.id, confirmName: "FIFA cup" });
    expect(await cup.all()).toHaveLength(0);
    await makeDraw(admin, { competitionId: cup.id, method: "random" });
    expect(await cup.all()).toHaveLength(4);
  });

  it("schedules rounds one after another without clashes", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 8);
    await fillSchedule(admin, {
      competitionId: cup.id,
      start: "2026-12-30T10:00",
      minutes: 15,
      venues: ["Console 1", "Console 2"],
    });
    const times = Object.fromEntries(
      (await cup.all()).map((match) => [
        match.key,
        `${match.scheduledAt!.toISOString().slice(11, 16)} ${match.venue}`,
      ]),
    );
    expect(times).toEqual({
      "KO-R1-M1": "04:00 Console 1",
      "KO-R1-M2": "04:00 Console 2",
      "KO-R1-M3": "04:15 Console 1",
      "KO-R1-M4": "04:15 Console 2",
      "KO-R2-M1": "04:30 Console 1",
      "KO-R2-M2": "04:30 Console 2",
      "KO-3RD": "04:45 Console 1",
      "KO-R3-M1": "05:00 Console 1",
    });
  });

  it("swaps first-round players and rejects it after the start", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 4);
    const other = await cup.match("KO-R1-M2");
    const swap = async () =>
      swapPlayers(admin, {
        ...target(await cup.match("KO-R1-M1")),
        side: "a",
        other: { matchId: other.id, side: "a" },
      });
    await swap();
    expect(await cup.sides("KO-R1-M1")).toEqual([2, 4]);
    expect(await cup.sides("KO-R1-M2")).toEqual([1, 3]);
    await cup.finalize("KO-R1-M1", goals(1, 0));
    await expect(swap()).rejects.toThrow(/has started/);
  });

  it("has no extra matches before the draw", async () => {
    const eventId = await newEvent();
    const { id } = await createCompetition(
      admin,
      competitionInput(eventId, "chess", "swiss"),
    );
    await addEntries(admin, {
      competitionId: id,
      participantIds: await newPeople(eventId, 6),
    });
    const [a, b] = await Entries.find({ competitionId: toId(id) }).lean();
    await expect(
      addExtraMatch(admin, {
        competitionId: id,
        a: String(a!._id),
        b: String(b!._id),
        note: "",
      }),
    ).rejects.toThrow(/draw first/);
  });

  it("keeps extra matches out of the bracket and the final order", async () => {
    const cup = await newCompetition(await newEvent(), "fifa", "knockout", 2);
    const [final] = await cup.all();
    await addExtraMatch(admin, {
      competitionId: cup.id,
      a: final!.sides[0]!.entryId!,
      b: final!.sides[1]!.entryId!,
      note: "Friendly",
    });
    await cup.finalize("KO-R1-M1", goals(1, 0));
    await confirmResults(admin, { competitionId: cup.id });
    await cup.finalize("EX-M1", goals(2, 2));
    expect((await Competitions.findById(cup.id).lean())!.status).toBe(
      "completed",
    );
    expect(await Matches.countDocuments({ competitionId: cup.id })).toBe(2);
  });
});
