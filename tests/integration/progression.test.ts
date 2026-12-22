import { describe, expect, it } from "vitest";
import {
  addEntries,
  confirmResults,
  createCompetition,
  clearDraw,
  decideTie,
  fillSchedule,
  makeDraw,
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
import {
  admin,
  competitionInput,
  goals,
  newCompetition,
  newEvent,
  newPeople,
  setupDatabase,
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
      entryId: match.sides[1]!.entryId!,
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
        entryId: other.sides[0]!.entryId!,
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
