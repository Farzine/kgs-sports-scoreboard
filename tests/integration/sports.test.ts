import { describe, expect, it } from "vitest";
import {
  addPair,
  addTeam,
  confirmResults,
  createCompetition,
  makeDraw,
} from "@/server/competitions";
import { saveEntry, saveScore } from "@/server/matches";
import { Competitions, Entries, Teams } from "@/server/models";
import { toId } from "@/server/records";
import { loadCompetitions } from "@/server/views";
import type { NfsRun } from "@/sports/nfs";
import {
  admin,
  competitionInput,
  newCompetition,
  newEvent,
  newPeople,
  setupDatabase,
  TestCompetition,
} from "../helpers/db";

setupDatabase();

const placements = async (id: string) => {
  const [doc, entries] = await Promise.all([
    Competitions.findById(toId(id)).lean(),
    Entries.find({ competitionId: toId(id) }).lean(),
  ]);
  const seeds = new Map(
    entries.map((entry) => [String(entry._id), entry.seed]),
  );
  return doc!.placements.map((row) => [row.place, seeds.get(row.entryId)]);
};

describe("Chess, Swiss", () => {
  it("pairs each round when the last one is over and never repeats a pair", async () => {
    const cup = await newCompetition(await newEvent(), "chess", "swiss", 6, {
      swissRounds: 3,
    });
    const met = new Set<string>();
    for (let round = 1; round <= 3; round++) {
      const matches = (await cup.all()).filter((m) => m.round === round);
      expect(matches).toHaveLength(3);
      for (const [index, match] of matches.entries()) {
        const pair = match.sides
          .map((side) => side.entryId)
          .sort()
          .join();
        expect(met.has(pair)).toBe(false);
        met.add(pair);
        await cup.finalize(match.key, {
          white: "a",
          result: index === 2 ? "draw" : "white",
          tiebreak: null,
          pgn: "",
          link: "",
        });
        // The next round waits for the whole of this one.
        const all = await cup.all();
        const next = all.filter((m) => m.round === round + 1);
        expect(next).toHaveLength(index === 2 && round < 3 ? 3 : 0);
      }
    }
  });

  it("refuses a game link that is not https", async () => {
    const cup = await newCompetition(await newEvent(), "chess", "knockout", 2);
    await expect(
      cup.finalize("KO-R1-M1", {
        white: "a",
        result: "white",
        tiebreak: null,
        pgn: "",
        link: "javascript:alert(1)",
      }),
    ).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("Teams", () => {
  it("lets one person play for a different team in every competition", async () => {
    const eventId = await newEvent();
    const people = await newPeople(eventId, 4);
    const cup = async (name: string) =>
      (
        await createCompetition(admin, {
          ...competitionInput(eventId, "fifa", "knockout"),
          name,
          entryKind: "team",
        })
      ).id;
    const add = (competitionId: string, label: string, ...who: number[]) =>
      addTeam(admin, {
        competitionId,
        label,
        participantIds: who.map((index) => people[index]!),
      });
    const first = await cup("First cup");
    const second = await cup("Second cup");
    await add(first, "Falcons", 0, 1);
    await add(second, "Red kites", 0, 2, 3);

    await expect(add(first, "Eagles", 1, 2)).rejects.toThrow(
      /already registered/,
    );
    await expect(add(first, "falcons", 2, 3)).rejects.toThrow(
      /already a team falcons/,
    );
    await add(first, "Eagles", 2, 3);

    // An entry from the time when an event had a list of teams.
    const team = await Teams.create({
      eventId: toId(eventId),
      name: "Old one",
    });
    await Entries.updateOne(
      { competitionId: toId(first), label: "Eagles" },
      { label: "", teamId: team._id },
    );
    const views = await loadCompetitions(eventId, false);
    expect(
      views.map((view) => [
        view.name,
        view.entries.map((entry) => [entry.name, entry.people.length]),
      ]),
    ).toEqual([
      [
        "First cup",
        [
          ["Falcons", 2],
          ["Old one", 2],
        ],
      ],
      ["Second cup", [["Red kites", 3]]],
    ]);
  });
});

describe("Table tennis, doubles", () => {
  it("enters pairs, keeps a live score and finds the winner", async () => {
    const eventId = await newEvent();
    const { id: competitionId } = await createCompetition(admin, {
      ...competitionInput(eventId, "table-tennis", "knockout"),
      entryKind: "pair",
    });
    const people = await newPeople(eventId, 4);
    const pair = (a: number, b: number) =>
      addPair(admin, {
        competitionId,
        participantIds: [people[a]!, people[b]!],
        label: "",
      });
    await pair(0, 1);
    await expect(pair(1, 2)).rejects.toThrow(/already registered/);
    await pair(2, 3);
    await makeDraw(admin, { competitionId, method: "seeded" });

    const cup = new TestCompetition(competitionId);
    const { id: matchId } = await cup.match("KO-R1-M1");
    const live = {
      games: [
        { a: 11, b: 8 },
        { a: 10, b: 10 },
      ],
    };
    const { version } = await saveScore(admin, {
      matchId,
      version: 0,
      confirmed: false,
      score: live,
    });
    expect(await cup.match("KO-R1-M1")).toMatchObject({
      status: "live",
      score: live,
      version,
    });
    // 11-10 is not over: a game needs two clear points.
    const score = (last: { a: number; b: number }) => ({
      games: [{ a: 11, b: 8 }, last],
    });
    await expect(
      cup.finalize("KO-R1-M1", score({ a: 11, b: 10 })),
    ).rejects.toMatchObject({ code: "invalid" });
    await cup.finalize("KO-R1-M1", score({ a: 12, b: 10 }));
    await confirmResults(admin, { competitionId });
    expect(await placements(competitionId)).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });
});

describe("Need for Speed, time trial", () => {
  it("ranks by time with penalties and leaves a disqualified driver behind", async () => {
    const cup = await newCompetition(await newEvent(), "nfs", "rounds", 5, {
      cut: { mode: "count", value: 2 },
      finalSize: 2,
    });
    const run = (timeMs: number, rest: Partial<NfsRun> = {}): NfsRun => ({
      status: "finished",
      timeMs,
      penaltyMs: 0,
      bestLapMs: null,
      vehicle: "",
      ...rest,
    });
    const enter = async (key: string, runs: Record<number, NfsRun>) => {
      const match = await cup.match(key);
      const entries = await Entries.find({
        competitionId: toId(cup.id),
      }).lean();
      for (const [seed, data] of Object.entries(runs))
        await saveEntry(admin, {
          matchId: match.id,
          entryId: String(
            entries.find((entry) => entry.seed === Number(seed))!._id,
          ),
          version: 0,
          data,
        });
      await cup.finalize(key, undefined);
    };
    await enter("RD-R1-H1-T1", {
      1: run(90_000, { penaltyMs: 5_000 }),
      2: run(80_000, { status: "dsq" }),
      3: run(92_000),
      4: run(93_000),
      5: run(94_000, { status: "dnf", timeMs: null }),
    });
    await enter("RD-R2-H1-T1", { 3: run(91_500), 4: run(91_499) });
    await confirmResults(admin, { competitionId: cup.id });
    // Driver 1 was fastest on the clock, but third after the penalty.
    expect((await placements(cup.id)).slice(0, 3)).toEqual([
      [1, 4],
      [2, 3],
      [3, 1],
    ]);
  });
});
