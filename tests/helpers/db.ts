import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { afterAll, beforeAll, inject } from "vitest";
import { sports, type Format, type Sport } from "@/sports";
import { defaultStructure, type Structure } from "@/tournament/types";
import type { CurrentUser } from "@/server/auth";
import * as competitions from "@/server/competitions";
import { connect } from "@/server/db";
import { createEvent } from "@/server/events";
import * as matches from "@/server/matches";
import { Entries, Matches, Participants } from "@/server/models";
import { matchData, toId, toMatchRow, type MatchRow } from "@/server/records";

/** Gives a test file its own empty database on the shared replica set. */
export function setupDatabase() {
  beforeAll(async () => {
    const uri = new URL(inject("mongo"));
    uri.pathname = `/test-${randomUUID().slice(0, 8)}`;
    process.env.MONGODB_URI = uri.toString();
    await connect();
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

const user = (rest: Partial<CurrentUser>): CurrentUser => ({
  id: String(new mongoose.Types.ObjectId()),
  name: "Test person",
  email: "test@example.com",
  role: "super_admin",
  eventIds: [],
  competitionIds: [],
  ...rest,
});
export const admin = user({ name: "Admin" });
export const makeUser = user;

export const eventInput = {
  title: "Test championship",
  description: "",
  date: "2026-12-30",
  timezone: "Asia/Dhaka",
  venue: "",
  status: "live" as const,
  sports: ["fifa", "chess", "nfs", "darts", "table-tennis"] as Sport[],
};

export const newEvent = async () => (await createEvent(admin, eventInput)).id;

export async function newPeople(eventId: string, count: number) {
  const people = await Participants.insertMany(
    Array.from({ length: count }, (_, i) => ({
      eventId: toId(eventId),
      name: `Player ${String(i + 1).padStart(2, "0")}`,
      department: i % 2 ? "Web" : "iOS",
    })),
  );
  return people.map((person) => String(person._id));
}

export const competitionInput = (
  eventId: string,
  sport: Sport,
  format: Format,
  structure: Partial<Structure> = {},
  rules: object = {},
) => ({
  eventId,
  sport,
  format,
  name: `${sports[sport].name} cup`,
  description: "",
  venue: "",
  startsAt: "",
  matchMinutes: 15,
  entryKind: "solo" as const,
  allowRepeatEntries: false,
  rules: { ...sports[sport].defaultRules, ...rules },
  structure: {
    ...defaultStructure(sports[sport].points, [...sports[sport].tiebreakers]),
    // Tests say how many groups they want.
    autoGroups: false,
    ...structure,
  },
});

/** A drawn competition with `count` entries, seeded in order. */
export async function newCompetition(
  eventId: string,
  sport: Sport,
  format: Format,
  count: number,
  structure: Partial<Structure> = {},
  rules: object = {},
) {
  const { id } = await competitions.createCompetition(
    admin,
    competitionInput(eventId, sport, format, structure, rules),
  );
  await competitions.addEntries(admin, {
    competitionId: id,
    participantIds: await newPeople(eventId, count),
  });
  await competitions.makeDraw(admin, { competitionId: id, method: "seeded" });
  return new TestCompetition(id);
}

export class TestCompetition {
  constructor(readonly id: string) {}

  async match(key: string): Promise<MatchRow> {
    const doc = await Matches.findOne({
      competitionId: toId(this.id),
      key,
    }).lean();
    if (!doc) throw new Error(`No match ${key}`);
    return toMatchRow(doc);
  }

  async all() {
    const docs = await Matches.find({ competitionId: toId(this.id) })
      .sort({ round: 1, position: 1 })
      .lean();
    return docs.map(toMatchRow);
  }

  /** Seeds of the two sides, or null when not known yet. */
  async sides(key: string) {
    const entries = await Entries.find({ competitionId: toId(this.id) }).lean();
    const seeds = new Map(
      entries.map((entry) => [String(entry._id), entry.seed]),
    );
    const match = await this.match(key);
    return match.sides.map((side) =>
      side.entryId ? seeds.get(side.entryId)! : null,
    );
  }

  async finalize(key: string, score: unknown, by = admin, confirmed = false) {
    const match = await this.match(key);
    return matches.finalizeMatch(by, {
      matchId: match.id,
      version: match.version,
      score,
      confirmed,
    });
  }

  async correct(key: string, score: unknown, confirmed = false, by = admin) {
    const match = await this.match(key);
    return matches.correctMatch(by, {
      matchId: match.id,
      version: match.version,
      score,
      confirmed,
    });
  }
}

export const goals = (a: number, b: number, pens?: [number, number]) => ({
  goals: { a, b },
  extra: null,
  pens: pens ? { a: pens[0], b: pens[1] } : null,
});

export { matchData };
