import "server-only";
import type { ClientSession } from "mongoose";
import { knockoutRounds, matchLabel, roundLabel } from "@/tournament/labels";
import { matchNumbers } from "@/tournament/numbers";
import { reconcile, type Tie } from "@/tournament/reconcile";
import type { CompetitionData, EntryData } from "@/tournament/types";
import { recordAudit, type AuditInput } from "./audit";
import type { CurrentUser } from "./auth";
import { connect, inTransaction } from "./db";
import { AppError } from "./errors";
import {
  Competitions,
  Entries,
  Events,
  Matches,
  Participants,
  Teams,
  type CompetitionDoc,
  type EntryDoc,
  type MatchDoc,
  type ParticipantDoc,
  type TeamDoc,
} from "./models";
import { authorize, type Permission } from "./permissions";
import { planNewMatches } from "./schedule";
import {
  byId,
  entryName,
  matchData,
  toCompetitionData,
  toEntryData,
  toId,
  toMatchRow,
  type MatchRow,
} from "./records";

export interface Work {
  session: ClientSession | undefined;
  competition: CompetitionDoc;
  /** Fields to save on the competition. Also seen by `data`. */
  set: Partial<CompetitionDoc>;
  data: CompetitionData;
  entries: EntryDoc[];
  /** Change, add or remove rows. The difference is saved. */
  matches: MatchRow[];
  now: Date;
  /** Scores this change clears by itself. The organiser is asked first. */
  lost: string[];
  nameOf(entryId: string | null): string;
  /** "Semi-final: Ann v Bob" for messages and the audit log. */
  describe(match: MatchRow): string;
  find(matchId: string): MatchRow;
  audit(input: Omit<AuditInput, "eventId" | "competitionId">): void;
}

export interface MutateOptions {
  /** The organiser has seen which later scores this clears. */
  confirmed?: boolean;
}

/** Everything a change works on, read in one round trip to the database. */
async function loadRows(
  _id: CompetitionDoc["_id"],
  session: ClientSession | undefined,
) {
  const [rows] = await Competitions.aggregate<{
    entries: EntryDoc[];
    matches: MatchDoc[];
    people: Pick<ParticipantDoc, "_id" | "name">[];
    teams: Pick<TeamDoc, "_id" | "name">[];
  }>([
    { $match: { _id } },
    { $project: { eventId: 1 } },
    {
      $lookup: {
        from: Entries.collection.name,
        localField: "_id",
        foreignField: "competitionId",
        pipeline: [{ $sort: { seed: 1 } }],
        as: "entries",
      },
    },
    {
      $lookup: {
        from: Matches.collection.name,
        localField: "_id",
        foreignField: "competitionId",
        pipeline: [{ $sort: { round: 1, position: 1 } }],
        as: "matches",
      },
    },
    {
      $lookup: {
        from: Participants.collection.name,
        localField: "entries.participantIds",
        foreignField: "_id",
        pipeline: [{ $project: { name: 1 } }],
        as: "people",
      },
    },
    {
      $lookup: {
        from: Teams.collection.name,
        localField: "eventId",
        foreignField: "eventId",
        pipeline: [{ $project: { name: 1 } }],
        as: "teams",
      },
    },
  ]).session(session ?? null);
  return rows!;
}

/**
 * The only way to change a competition, its entries or its matches.
 *
 * `work` edits the loaded rows. Then qualifiers are moved with `reconcile()`,
 * the difference is saved, the audit entries are written and the event's
 * revision goes up, all in one transaction. Raising the competition's revision
 * first makes two simultaneous changes conflict, so one of them runs again on
 * the result of the other.
 */
export async function mutateCompetition<T>(
  user: CurrentUser,
  /** Its id, or a stored match of it, which also says which event it is in. */
  target: string | { competitionId: string; eventId: string },
  permission: Permission,
  work: (context: Work) => Promise<T> | T,
  { confirmed = false }: MutateOptions = {},
): Promise<T & { ties: Tie[] }> {
  const { transactions } = await connect();

  // Scope comes from what is stored, never from the request.
  const { competitionId, eventId } =
    typeof target === "string" ? await scopeOf(target) : target;
  const _id = toId(competitionId);
  authorize(user, permission, { eventId, competitionId });

  const run = () =>
    inTransaction(async (session) => {
      const competition = await Competitions.findOneAndUpdate(
        { _id },
        { $inc: { revision: 1 } },
        { session, returnDocument: "after" },
      ).lean();
      if (!competition)
        throw new AppError("missing", "This competition was deleted.");

      const rows = await loadRows(_id, session);
      const { entries, matches: matchDocs } = rows;
      const people = byId(rows.people);
      const teams = byId(rows.teams);
      const names = new Map(
        entries.map((entry) => [
          String(entry._id),
          entryName(entry, people, teams),
        ]),
      );

      const original = new Map(
        matchDocs.map((doc) => [String(doc._id), toMatchRow(doc)]),
      );
      const set: Partial<CompetitionDoc> = {};
      const audits: AuditInput[] = [];
      const context: Work = {
        session,
        competition,
        set,
        get data() {
          return toCompetitionData({ ...competition, ...set });
        },
        entries,
        matches: structuredClone([...original.values()]),
        now: new Date(),
        lost: [],
        nameOf: (id) => (id && names.get(id)) || "To be decided",
        describe(match) {
          if (match.stage === "round")
            return roundLabel(match, context.data.structure);
          const label = matchLabel(
            match,
            knockoutRounds(context.matches),
            matchNumbers(competition.sport, context.matches),
          );
          return `${label}: ${match.sides.map((side) => context.nameOf(side.entryId)).join(" v ")}`;
        },
        find(matchId) {
          const match = context.matches.find((row) => row.id === matchId);
          if (!match) throw new AppError("missing", "This match was removed.");
          return match;
        },
        audit: (input) => audits.push(input),
      };

      const result = await work(context);
      const ties = settle(context, original, confirmed);
      await planNewMatches(context);
      await save(context, original);

      if (audits.length)
        await recordAudit(
          user,
          audits.map((input) => ({ ...input, eventId, competitionId })),
          session,
        );
      // Last, so that other competitions wait as briefly as possible.
      await Events.updateOne(
        { _id: competition.eventId },
        { $inc: { revision: 1 } },
        { session },
      );
      return { ...result, ties } as T & { ties: Tie[] };
    });

  return transactions ? run() : withLease(competitionId, run);
}

async function scopeOf(competitionId: string) {
  const stored = await Competitions.findById(toId(competitionId))
    .select("eventId")
    .lean();
  if (!stored) throw new AppError("missing", "This competition was deleted.");
  return { competitionId, eventId: String(stored.eventId) };
}

/** Moves qualifiers and keeps the competition's status in step. */
function settle(
  context: Work,
  original: Map<string, MatchRow>,
  confirmed: boolean,
): Tie[] {
  const { competition, set, matches, entries } = context;
  if (!matches.length) return [];

  const labels = new Map(
    matches.map((match) => [match.key, context.describe(match)]),
  );
  const result = reconcile(
    context.data,
    entries.map((entry): EntryData => toEntryData(entry)),
    matches.map(matchData),
  );
  if (context.lost.length + result.discards.length && !confirmed)
    throw new AppError(
      "confirm",
      context.lost.length
        ? "Scores that are already entered will be cleared."
        : "This changes who plays in later matches. Their scores will be cleared.",
      [
        ...context.lost,
        ...result.discards.map((key) => labels.get(key) ?? key),
      ],
    );

  const rows = new Map(matches.map((row) => [row.key, row]));
  context.matches = result.matches.map((match) => {
    const row = rows.get(match.key);
    if (!row) return newRow(match);
    const cleared = row.status !== "scheduled" && match.status === "scheduled";
    return {
      ...row,
      ...match,
      startedAt: cleared ? null : row.startedAt,
      completedAt: match.status === "completed" ? row.completedAt : null,
    };
  });
  for (const key of result.discards) {
    const row = rows.get(key)!;
    context.audit({
      action: "match.cleared",
      summary: `Cleared by an earlier change. ${labels.get(key)}`,
      matchId: row.id || null,
      before: matchData(row),
    });
  }

  const results = (list: Iterable<MatchRow>) =>
    JSON.stringify(
      [...list].filter((row) => row.stage !== "extra").map(matchData),
    );
  const resultsChanged =
    results(context.matches) !== results(original.values()) ||
    set.tieDecisions !== undefined;
  const status = set.status ?? competition.status;
  if (status === "completed" && resultsChanged) {
    // Final results are no longer final once anything changes.
    const before = competition.placements;
    Object.assign(set, { status: "live", placements: [], confirmedAt: null });
    context.audit({
      action: "competition.unconfirmed",
      summary: `${competition.name} is no longer final because a result changed`,
      before,
    });
  } else if (
    status === "ready" &&
    context.matches.some(
      (match) => match.status !== "scheduled" && match.result?.type !== "bye",
    )
  ) {
    set.status = "live";
  }
  return result.ties;
}

export const newRow = (match: MatchRow | Parameters<typeof matchData>[0]) => ({
  ...matchData(match),
  id: "",
  venue: "",
  note: "",
  scheduledAt: null,
  startedAt: null,
  completedAt: null,
  version: 0,
});

const details = (row: MatchRow) => ({
  venue: row.venue,
  note: row.note,
  scheduledAt: row.scheduledAt,
  startedAt: row.startedAt,
  completedAt: row.completedAt,
});

async function save(context: Work, original: Map<string, MatchRow>) {
  const { competition, session, set } = context;
  const kept = new Set(context.matches.map((row) => row.id).filter(Boolean));
  const removed = [...original.keys()].filter((id) => !kept.has(id));
  if (removed.length)
    await Matches.deleteMany({ _id: { $in: removed.map(toId) } }, { session });

  const updates = context.matches.flatMap((row) => {
    const old = original.get(row.id);
    if (!old) return [];
    const data = matchData(row);
    const resultChanged =
      JSON.stringify(data) !== JSON.stringify(matchData(old));
    if (
      !resultChanged &&
      JSON.stringify(details(row)) === JSON.stringify(details(old))
    )
      return [];
    return [
      {
        updateOne: {
          filter: { _id: toId(row.id), version: old.version },
          update: {
            $set: { ...data, ...details(row) },
            ...(resultChanged && { $inc: { version: 1 } }),
          },
        },
      },
    ];
  });
  if (updates.length) {
    const { matchedCount } = await Matches.bulkWrite(updates, { session });
    if (matchedCount !== updates.length) throw staleError();
  }

  const added = context.matches.filter((row) => !row.id);
  if (added.length)
    await Matches.insertMany(
      added.map((row) => ({
        ...matchData(row),
        ...details(row),
        eventId: competition.eventId,
        competitionId: competition._id,
      })),
      { session },
    );

  if (Object.keys(set).length)
    await Competitions.updateOne(
      { _id: competition._id },
      { $set: set },
      { session },
    );
}

export const staleError = () =>
  new AppError(
    "conflict",
    "Someone else changed this while you were editing. The latest version is shown now. Check it and try again.",
  );

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Replaces a transaction's isolation on a standalone MongoDB server. */
async function withLease<T>(id: string, work: () => Promise<T>): Promise<T> {
  const _id = toId(id);
  for (let attempt = 0; attempt < 40; attempt++) {
    const now = new Date();
    const until = new Date(now.getTime() + 15_000);
    const locked = await Competitions.updateOne(
      { _id, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
      { $set: { lockedUntil: until } },
    );
    if (locked.modifiedCount) {
      try {
        return await work();
      } finally {
        await Competitions.updateOne(
          { _id, lockedUntil: until },
          { $set: { lockedUntil: null } },
        );
      }
    }
    await pause(100);
  }
  throw new AppError(
    "conflict",
    "This competition is busy. Try again in a moment.",
  );
}

/** For changes outside competitions that spectators can see. */
export async function touchEvent(eventId: string, session?: ClientSession) {
  await Events.updateOne(
    { _id: toId(eventId) },
    { $inc: { revision: 1 } },
    { session },
  );
}
