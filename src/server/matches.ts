import "server-only";
import { z } from "zod";
import { duelEngine, fieldEngine, type Side } from "@/sports";
import { fromLocalInput } from "@/lib/time";
import {
  hasProgress,
  isDuel,
  newMatch,
  type MatchData,
} from "@/tournament/types";
import type { CurrentUser } from "./auth";
import { connect } from "./db";
import { AppError } from "./errors";
import { Audits, Events, Matches } from "./models";
import { mutateCompetition, newRow, staleError, type Work } from "./mutate";
import { idSchema, matchData, toId, type MatchRow } from "./records";

const matchTarget = z.object({
  matchId: idSchema,
  version: z.number().int().min(0),
  confirmed: z.boolean().default(false),
});
const sideSchema = z.enum(["a", "b"]);

export const saveScoreSchema = matchTarget.extend({ score: z.unknown() });
export const saveEntrySchema = z.object({
  matchId: idSchema,
  entryId: idSchema,
  version: z.number().int().min(0),
  data: z.unknown(),
});
export const matchTargetSchema = matchTarget;
export const finalizeSchema = matchTarget.extend({
  score: z.unknown().optional(),
});
export const walkoverSchema = matchTarget.extend({ winner: sideSchema });
export const correctSchema = matchTarget.extend({
  score: z.unknown().optional(),
  field: z
    .array(z.object({ entryId: idSchema, data: z.unknown() }))
    .max(500)
    .optional(),
});
export const scheduleSchema = z.object({
  matchId: idSchema,
  /** Wall clock in the event's timezone. Empty removes the time. */
  scheduledAt: z.string().max(16),
  venue: z.string().trim().max(60),
});
export const editMatchSchema = matchTarget.extend(scheduleSchema.shape).extend({
  /** Null follows the results. */
  players: z.tuple([idSchema.nullable(), idSchema.nullable()]),
  /** The score was right, but the wrong player was shown. */
  keepScore: z.boolean().default(false),
});
export const swapSchema = matchTarget.extend({
  side: sideSchema,
  /** The place in the first knockout round to swap with. */
  other: z.object({ matchId: idSchema, side: sideSchema }),
});
export const extraMatchSchema = z.object({
  competitionId: idSchema,
  a: idSchema,
  b: idSchema,
  note: z.string().trim().max(80),
});
export const restoreSchema = z.object({
  auditId: idSchema,
  confirmed: z.boolean().default(false),
});

async function competitionOf(matchId: string) {
  await connect();
  const match = await Matches.findById(toId(matchId))
    .select("competitionId eventId")
    .lean();
  if (!match) throw new AppError("missing", "This match was removed.");
  return {
    competitionId: String(match.competitionId),
    eventId: String(match.eventId),
  };
}

function load(work: Work, input: { matchId: string; version: number }) {
  const match = work.find(input.matchId);
  if (match.version !== input.version) throw staleError();
  return match;
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  throw new AppError(
    "invalid",
    parsed.error.issues[0]?.message ?? "Check the score.",
  );
}

function requirePlayers(match: MatchData) {
  if (isDuel(match) && match.sides.some((side) => !side.entryId))
    throw new AppError("invalid", "Both players must be known first.");
  if (match.result?.type === "bye")
    throw new AppError("invalid", "A bye has no score.");
}

function requireOpen(match: MatchData) {
  requirePlayers(match);
  if (match.status === "completed")
    throw new AppError(
      "conflict",
      "This result is final. Correct it or reopen the match first.",
    );
}

function setScore(work: Work, match: MatchRow, input: unknown) {
  const engine = duelEngine(work.competition.sport);
  const { rules } = work.data;
  const score = parse(engine.scoreSchema, input);
  const impossible = engine.impossible(score, rules);
  if (impossible) throw new AppError("invalid", impossible);
  match.score = score;
}

function setEntry(
  work: Work,
  match: MatchRow,
  entryId: string,
  input: unknown,
) {
  const engine = fieldEngine(work.competition.sport);
  const { rules } = work.data;
  const slot = match.field.find((item) => item.entryId === entryId);
  if (!slot)
    throw new AppError("missing", "This entry is no longer in the round.");
  const data = parse(engine.entrySchema, input);
  const impossible = engine.impossible(data, rules);
  if (impossible)
    throw new AppError("invalid", `${work.nameOf(entryId)}: ${impossible}`);
  slot.data = data;
  // The number the match is about to get. It only goes up, also after a reset,
  // so an old form never matches a newer score by accident.
  slot.version = match.version + 1;
}

function start(work: Work, match: MatchRow) {
  if (match.status !== "scheduled") return;
  match.status = "live";
  match.startedAt = work.now;
}

/** Works out the official result, or explains what is missing. */
function complete(work: Work, match: MatchRow) {
  const { rules } = work.data;
  if (isDuel(match)) {
    if (match.score === null)
      throw new AppError("invalid", "Enter the score first.");
    const verdict = duelEngine(work.competition.sport).evaluate(
      match.score,
      rules,
      { mustDecide: match.stage === "knockout" },
    );
    if (!verdict.ok) throw new AppError("invalid", verdict.problems.join(" "));
    match.result = { type: "played", outcome: verdict.outcome };
  } else {
    const engine = fieldEngine(work.competition.sport);
    const problems = match.field.flatMap((slot) => {
      const problem = engine.incomplete(slot.data, rules);
      return problem ? [`${work.nameOf(slot.entryId)} ${problem}.`] : [];
    });
    if (problems.length)
      throw new AppError(
        "invalid",
        "Every player needs a score or has to be marked absent.",
        problems,
      );
    match.result = { type: "played", outcome: null };
  }
  match.status = "completed";
  match.startedAt ??= work.now;
  match.completedAt = work.now;
}

function resultText(work: Work, match: MatchRow) {
  if (!isDuel(match)) return `${work.describe(match)}, round closed`;
  if (match.result?.type === "walkover") {
    const winner = match.sides[match.result.outcome === "a" ? 0 : 1];
    return `${work.describe(match)}, walkover for ${work.nameOf(winner!.entryId)}`;
  }
  const summary = duelEngine(work.competition.sport).summary(
    match.score,
    work.data.rules,
  );
  return `${work.describe(match)}, ${summary.a}-${summary.b}${summary.detail ? ` (${summary.detail})` : ""}`;
}

export async function saveScore(
  user: CurrentUser,
  input: z.infer<typeof saveScoreSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(user, target, "score", (work) => {
    const match = load(work, input);
    requireOpen(match);
    const before = match.score;
    const old = JSON.stringify(matchData(match));
    setScore(work, match, input.score);
    start(work, match);
    // The version only goes up when something changed.
    if (JSON.stringify(matchData(match)) === old)
      return { version: match.version };
    work.audit({
      action: "match.score",
      summary: resultText(work, match),
      matchId: match.id,
      before,
      after: match.score,
    });
    return { version: match.version + 1 };
  });
}

/** Saves one entry of a ranked round, so several people can enter scores. */
export async function saveEntry(
  user: CurrentUser,
  input: z.infer<typeof saveEntrySchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(user, target, "score", (work) => {
    const match = work.find(input.matchId);
    requireOpen(match);
    const slot = match.field.find((item) => item.entryId === input.entryId);
    if (slot && slot.version !== input.version) throw staleError();
    const before = slot?.data;
    setEntry(work, match, input.entryId, input.data);
    start(work, match);
    work.audit({
      action: "match.score",
      summary: `${work.describe(match)}, ${work.nameOf(input.entryId)}: ${
        fieldEngine(work.competition.sport).summary(slot!.data, work.data.rules)
          .primary
      }`,
      matchId: match.id,
      before,
      after: slot!.data,
    });
    return { version: slot!.version };
  });
}

export async function startMatch(
  user: CurrentUser,
  input: z.infer<typeof matchTargetSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(user, target, "score", (work) => {
    const match = load(work, input);
    requireOpen(match);
    if (match.status === "live") return {};
    start(work, match);
    if (isDuel(match))
      match.score ??= duelEngine(work.competition.sport).empty(work.data.rules);
    work.audit({
      action: "match.started",
      summary: work.describe(match),
      matchId: match.id,
    });
    return {};
  });
}

export async function finalizeMatch(
  user: CurrentUser,
  input: z.infer<typeof finalizeSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(
    user,
    target,
    "score",
    (work) => {
      const match = load(work, input);
      requireOpen(match);
      const before = matchData(match);
      if (isDuel(match) && input.score !== undefined)
        setScore(work, match, input.score);
      complete(work, match);
      work.audit({
        action: "match.finalized",
        summary: resultText(work, match),
        matchId: match.id,
        before,
        after: matchData(match),
      });
      return {};
    },
    input,
  );
}

export async function awardWalkover(
  user: CurrentUser,
  input: z.infer<typeof walkoverSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(
    user,
    target,
    "score",
    (work) => {
      const match = load(work, input);
      requireOpen(match);
      if (!isDuel(match))
        throw new AppError("invalid", "Mark absent players in the round.");
      const before = matchData(match);
      match.score = null;
      match.status = "completed";
      match.startedAt ??= work.now;
      match.completedAt = work.now;
      match.result = { type: "walkover", outcome: input.winner as Side };
      work.audit({
        action: "match.finalized",
        summary: resultText(work, match),
        matchId: match.id,
        before,
        after: matchData(match),
      });
      return {};
    },
    input,
  );
}

/** Replaces a final result in one step, so later rounds see only the outcome. */
export async function correctMatch(
  user: CurrentUser,
  input: z.infer<typeof correctSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(
    user,
    target,
    "manage",
    (work) => {
      const match = load(work, input);
      requirePlayers(match);
      if (match.status !== "completed")
        throw new AppError("invalid", "Only a final result can be corrected.");
      const before = matchData(structuredClone(match));
      if (isDuel(match)) setScore(work, match, input.score);
      else
        for (const { entryId, data } of input.field ?? [])
          setEntry(work, match, entryId, data);
      const { completedAt } = match;
      complete(work, match);
      match.completedAt = completedAt;
      work.audit({
        action: "match.corrected",
        summary: resultText(work, match),
        matchId: match.id,
        before,
        after: matchData(match),
      });
      return {};
    },
    input,
  );
}

export async function reopenMatch(
  user: CurrentUser,
  input: z.infer<typeof matchTargetSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(
    user,
    target,
    "manage",
    (work) => {
      const match = load(work, input);
      requirePlayers(match);
      if (match.status !== "completed")
        throw new AppError("invalid", "This match is already open.");
      const before = matchData(structuredClone(match));
      match.status = "live";
      match.result = null;
      work.audit({
        action: "match.reopened",
        summary: work.describe(match),
        matchId: match.id,
        before,
      });
      return {};
    },
    input,
  );
}

export async function resetMatch(
  user: CurrentUser,
  input: z.infer<typeof matchTargetSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(
    user,
    target,
    "manage",
    (work) => {
      const match = load(work, input);
      requirePlayers(match);
      const before = matchData(structuredClone(match));
      match.status = "scheduled";
      match.score = null;
      match.result = null;
      match.startedAt = null;
      match.completedAt = null;
      if (!isDuel(match)) {
        const engine = fieldEngine(work.competition.sport);
        for (const slot of match.field) {
          slot.data = engine.empty(work.data.rules);
          slot.version = 0;
        }
      }
      work.audit({
        action: "match.reset",
        summary: work.describe(match),
        matchId: match.id,
        before,
      });
      return {};
    },
    input,
  );
}

/** Puts back the state a match had before an audited change. */
export async function restoreMatch(
  user: CurrentUser,
  input: z.infer<typeof restoreSchema>,
) {
  await connect();
  const audit = await Audits.findById(toId(input.auditId)).lean();
  const saved = audit?.before as MatchData | null | undefined;
  if (!audit?.matchId || !audit.competitionId || !saved?.key)
    throw new AppError(
      "missing",
      "This entry has no earlier state to restore.",
    );
  const matchId = String(audit.matchId);

  return mutateCompetition(
    user,
    String(audit.competitionId),
    "manage",
    (work) => {
      const match = work.find(matchId);
      // Who is on which side matters: the score belongs to the sides.
      const players = (data: MatchData) =>
        JSON.stringify([
          data.sides.map((side) => side.entryId),
          data.field.map((slot) => slot.entryId).toSorted(),
        ]);
      if (players(saved) !== players(match))
        throw new AppError(
          "invalid",
          "The players of this match have changed, so the old score does not fit.",
        );
      const before = matchData(structuredClone(match));
      match.status = saved.status;
      match.score = saved.score;
      match.result = saved.result;
      // Keep counting up, so forms opened before the restore are out of date.
      match.field = saved.field.map((slot) => ({
        ...slot,
        version: slot.version && match.version + 1,
      }));
      match.completedAt = saved.status === "completed" ? work.now : null;
      match.startedAt = saved.status === "scheduled" ? null : work.now;
      work.audit({
        action: "match.restored",
        summary: work.describe(match),
        matchId,
        before,
        after: matchData(match),
      });
      return {};
    },
    input,
  );
}

/** Reads a time as people in the event say it. Empty is no time. */
async function eventTime(work: Work, text: string) {
  if (!text) return null;
  const event = await Events.findById(work.competition.eventId, null, {
    session: work.session,
  })
    .select("timezone")
    .lean();
  const at = fromLocalInput(text, event!.timezone);
  if (!at) throw new AppError("invalid", "Enter a valid date and time.");
  return at;
}

export async function scheduleMatch(
  user: CurrentUser,
  input: z.infer<typeof scheduleSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(user, target, "manage", async (work) => {
    const match = work.find(input.matchId);
    const at = await eventTime(work, input.scheduledAt);
    const before = { scheduledAt: match.scheduledAt, venue: match.venue };
    match.scheduledAt = at;
    match.venue = input.venue;
    work.audit({
      action: "match.scheduled",
      summary: work.describe(match),
      matchId: match.id,
      before,
      after: { scheduledAt: at, venue: input.venue },
    });
    return {};
  });
}

/**
 * Changes the players, the time and the place of a match in the bracket. A
 * chosen player is kept beside the source, so reconcile() still works out all
 * places. Someone from another match of the same round swaps places.
 */
export async function editMatch(
  user: CurrentUser,
  input: z.infer<typeof editMatchSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(
    user,
    target,
    "manage",
    async (work) => {
      const match = load(work, input);
      if (match.stage !== "knockout")
        throw new AppError(
          "invalid",
          "Only matches of the bracket can be edited here.",
        );
      const before = {
        ...matchData(structuredClone(match)),
        scheduledAt: match.scheduledAt,
        venue: match.venue,
      };
      match.scheduledAt = await eventTime(work, input.scheduledAt);
      match.venue = input.venue;

      const [first, second] = input.players;
      if (first && first === second)
        throw new AppError("invalid", "Choose two different players.");
      const wanted = input.players.map((entryId, index) => ({
        entryId,
        side: match.sides[index]!,
      }));
      const moves = wanted.filter(
        ({ entryId, side }) => entryId !== (side.fixed ?? null),
      );
      for (const { entryId, side } of moves)
        putInPlace(work, match, side, entryId, input.keepScore);

      work.audit({
        action: moves.length ? "match.players" : "match.scheduled",
        summary: work.describe({
          ...match,
          sides: match.sides.map((side) => ({
            ...side,
            entryId: side.fixed ?? side.entryId,
          })),
        }),
        matchId: match.id,
        before,
        after: {
          ...matchData(match),
          scheduledAt: match.scheduledAt,
          venue: match.venue,
        },
      });
      return {};
    },
    input,
  );
}

function putInPlace(
  work: Work,
  match: MatchRow,
  side: MatchRow["sides"][number],
  entryId: string | null,
  keepScore: boolean,
) {
  if (match.key === "KO-F2")
    throw new AppError(
      "invalid",
      "The second match has the players of the first. Change them there.",
    );
  if (side.source.type === "bye")
    throw new AppError("invalid", "Nobody can be put in the place of a bye.");
  if (!entryId) {
    delete side.fixed;
    return;
  }
  if (!work.entries.some((entry) => String(entry._id) === entryId))
    throw new AppError("missing", "Choose a player from this competition.");
  const replaced = side.fixed ?? side.entryId;
  const other = work.matches
    .filter((row) => row.stage === "knockout" && row.round === match.round)
    .flatMap((row) => row.sides.map((place) => ({ row, place })))
    .find(
      ({ place }) =>
        place !== side && (place.fixed ?? place.entryId) === entryId,
    );
  // Later places follow from this round, so whoever swaps takes them along.
  // Anyone else, or whoever was put there by hand, would play twice.
  const busy = work.matches.find(
    (row) =>
      row.stage === "knockout" &&
      row.status !== "completed" &&
      row.round !== match.round &&
      row.sides.some(
        (place) => (place.fixed ?? (other ? null : place.entryId)) === entryId,
      ),
  );
  if (busy)
    throw new AppError(
      "conflict",
      `${work.nameOf(entryId)} still has to play another match. Change the players there first.`,
      [`${work.describe(busy)}.`],
    );
  if (other?.row === match && !replaced)
    throw new AppError("invalid", "Choose two different players.");
  if (other && !replaced)
    throw new AppError(
      "conflict",
      `${work.nameOf(entryId)} is in another match of this round. Put someone else there first.`,
      [work.describe(other.row)],
    );
  side.fixed = entryId;
  // With the entry in place already, reconcile() sees no move and no reason to
  // clear the score.
  if (keepScore) side.entryId = entryId;
  if (other && replaced) {
    other.place.fixed = replaced;
    if (keepScore && other.row === match) other.place.entryId = replaced;
  }
}

/** Swaps two places in the first knockout round before the knockout starts. */
export async function swapPlayers(
  user: CurrentUser,
  input: z.infer<typeof swapSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(user, target, "manage", (work) => {
    const match = load(work, input);
    const other = work.find(input.other.matchId);
    const place = (row: MatchRow, side: Side) => {
      const found = row.sides[side === "a" ? 0 : 1];
      if (
        row.stage === "knockout" &&
        (found?.source.type === "entry" || found?.source.type === "group")
      )
        return found;
      throw new AppError(
        "invalid",
        "Only places filled by the draw can be swapped.",
      );
    };
    const mine = place(match, input.side);
    const theirs = place(other, input.other.side);
    if (
      work.matches.some((row) => row.stage === "knockout" && hasProgress(row))
    )
      throw new AppError(
        "invalid",
        "Players cannot be swapped once a knockout match has started.",
      );
    const kept = { ...mine };
    delete mine.fixed;
    Object.assign(mine, theirs);
    delete theirs.fixed;
    Object.assign(theirs, kept);
    for (const row of [match, other]) {
      row.result = null;
      row.status = "scheduled";
    }
    work.audit({
      action: "match.players",
      summary: `Swapped players. ${work.describe(match)}`,
      matchId: match.id,
    });
    return {};
  });
}

/** A friendly or a decider. It never counts in standings. */
export async function addExtraMatch(
  user: CurrentUser,
  input: z.infer<typeof extraMatchSchema>,
) {
  return mutateCompetition(user, input.competitionId, "manage", (work) => {
    if (input.a === input.b)
      throw new AppError("invalid", "Choose two different players.");
    const known = new Set(work.entries.map((entry) => String(entry._id)));
    if (!known.has(input.a) || !known.has(input.b))
      throw new AppError("missing", "Choose players from this competition.");
    if (work.competition.status === "setup")
      throw new AppError("invalid", "Make the draw first.");
    if (work.competition.format === "rounds")
      throw new AppError(
        "invalid",
        "This competition is played in rounds, not in matches.",
      );
    const extras = work.matches.filter((match) => match.stage === "extra");
    const position = Math.max(0, ...extras.map((match) => match.position)) + 1;
    const row: MatchRow = {
      ...newRow(
        newMatch({
          key: `EX-M${position}`,
          stage: "extra",
          round: 1,
          position,
          sides: [input.a, input.b].map((entryId) => ({
            source: { type: "entry", entryId },
            entryId,
          })),
        }),
      ),
      note: input.note,
    };
    work.matches.push(row);
    work.audit({ action: "match.created", summary: work.describe(row) });
    return {};
  });
}

export async function removeExtraMatch(
  user: CurrentUser,
  input: z.infer<typeof matchTargetSchema>,
) {
  const target = await competitionOf(input.matchId);
  return mutateCompetition(user, target, "manage", (work) => {
    const match = load(work, input);
    if (match.stage !== "extra")
      throw new AppError(
        "invalid",
        "Matches from the draw cannot be removed one by one.",
      );
    work.matches = work.matches.filter((row) => row !== match);
    work.audit({
      action: "match.removed",
      summary: work.describe(match),
      before: matchData(match),
    });
    return {};
  });
}
