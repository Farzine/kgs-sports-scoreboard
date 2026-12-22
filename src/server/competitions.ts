import "server-only";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { isField, sports } from "@/sports";
import { competitionFields } from "@/lib/schemas";
import { fromLocalInput } from "@/lib/time";
import { drawCompetition, drawProblem } from "@/tournament/draw";
import { computePlacements } from "@/tournament/placements";
import { reconcile, settledTies } from "@/tournament/reconcile";
import { hasProgress, sameEntries, sportSchema } from "@/tournament/types";
import { recordAudit } from "./audit";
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
} from "./models";
import { mutateCompetition, newRow, type Work } from "./mutate";
import { authorize } from "./permissions";
import { idSchema, matchData, toEntryData, toId } from "./records";
import { uniqueSlug } from "./slug";

export const createCompetitionSchema = z.object({
  eventId: idSchema,
  sport: sportSchema,
  ...competitionFields,
  rules: z.record(z.string(), z.unknown()),
});
export const updateCompetitionSchema = createCompetitionSchema
  .omit({ eventId: true, sport: true })
  .extend({ competitionId: idSchema });
export const competitionTargetSchema = z.object({ competitionId: idSchema });
export const publishSchema = competitionTargetSchema.extend({
  published: z.boolean(),
});
export const addEntriesSchema = competitionTargetSchema.extend({
  /** People who each get their own entry. */
  participantIds: z
    .array(idSchema)
    .min(1, "Choose at least one person.")
    .max(500),
});
export const addPairSchema = competitionTargetSchema.extend({
  participantIds: z.array(idSchema).length(2, "Choose two people."),
  label: z.string().trim().max(60),
});
export const addTeamSchema = competitionTargetSchema.extend({
  teamId: idSchema,
});
export const removeEntrySchema = competitionTargetSchema.extend({
  entryId: idSchema,
});
export const seedOrderSchema = competitionTargetSchema.extend({
  entryIds: z.array(idSchema).max(500),
});
export const drawSchema = competitionTargetSchema.extend({
  method: z.enum(["random", "seeded"]),
});
export const typedConfirmSchema = competitionTargetSchema.extend({
  /** The competition's name, typed by the organiser. */
  confirmName: z.string(),
});
export const decideTieSchema = competitionTargetSchema.extend({
  key: z.string().max(40),
  entryIds: z.array(idSchema).min(2).max(100),
  confirmed: z.boolean().default(false),
});
export const fillScheduleSchema = competitionTargetSchema.extend({
  start: z.string().max(16),
  minutes: z.number().int().min(1).max(480),
  /** Tables, boards or consoles that can be used at the same time. */
  venues: z.array(z.string().trim().min(1).max(60)).min(1).max(30),
});

function parseRules(sport: CompetitionDoc["sport"], rules: unknown) {
  const parsed = sports[sport].rulesSchema.safeParse(rules);
  if (parsed.success) return parsed.data as Record<string, unknown>;
  const issue = parsed.error.issues[0]!;
  throw new AppError(
    "invalid",
    `Rules: ${issue.path.join(" ")} ${issue.message}`,
  );
}

function checkFormat({
  sport,
  format,
  entryKind,
}: Pick<CompetitionDoc, "sport" | "format" | "entryKind">) {
  if (!sports[sport].formats.includes(format))
    throw new AppError(
      "invalid",
      `${sports[sport].name} cannot be played in this format.`,
    );
  if (isField(format) && entryKind !== "solo")
    throw new AppError("invalid", "Ranked rounds are played individually.");
}

async function readStart(value: string, eventId: string) {
  if (!value) return null;
  const event = await Events.findById(toId(eventId)).select("timezone").lean();
  const date = event && fromLocalInput(value, event.timezone);
  if (!date) throw new AppError("invalid", "Enter a valid start time.");
  return date;
}

export async function createCompetition(
  user: CurrentUser,
  input: z.infer<typeof createCompetitionSchema>,
) {
  authorize(user, "manage", { eventId: input.eventId });
  await connect();
  checkFormat(input);
  const event = await Events.findById(toId(input.eventId)).lean();
  if (!event) throw new AppError("missing", "This event was deleted.");
  if (!event.sports.includes(input.sport))
    throw new AppError(
      "invalid",
      `${sports[input.sport].name} is switched off for this event.`,
    );
  const rules = parseRules(input.sport, input.rules);
  const startsAt = await readStart(input.startsAt, input.eventId);
  const slug = await uniqueSlug(input.name, async (slug) =>
    Boolean(await Competitions.exists({ eventId: event._id, slug })),
  );

  return inTransaction(async (session) => {
    const [competition] = await Competitions.create(
      [{ ...input, slug, rules, startsAt, eventId: event._id }],
      { session },
    );
    const id = String(competition!._id);
    await recordAudit(
      user,
      {
        action: "competition.created",
        summary: input.name,
        eventId: input.eventId,
        competitionId: id,
        after: { format: input.format, rules, structure: input.structure },
      },
      session,
    );
    return { id };
  });
}

export async function updateCompetition(
  user: CurrentUser,
  { competitionId, ...input }: z.infer<typeof updateCompetitionSchema>,
) {
  return mutateCompetition(user, competitionId, "manage", async (work) => {
    const { competition } = work;
    const rules = parseRules(competition.sport, input.rules);
    checkFormat({ ...input, sport: competition.sport });
    const same = (x: unknown, y: unknown) =>
      JSON.stringify(sortKeys(x)) === JSON.stringify(sortKeys(y));

    const shapeChanged =
      input.format !== competition.format ||
      !same(input.structure, competition.structure);
    if (shapeChanged && work.matches.length)
      throw new AppError(
        "invalid",
        "The draw is based on the current format. Clear the draw before changing it.",
      );
    if (!same(rules, work.data.rules) && work.matches.some(hasProgress))
      throw new AppError(
        "invalid",
        "Scoring rules cannot change once a match has started.",
      );
    if (input.entryKind !== competition.entryKind && work.entries.length)
      throw new AppError(
        "invalid",
        "Remove the entries before changing who can enter.",
      );

    const before = {
      name: competition.name,
      format: competition.format,
      rules: competition.rules,
      structure: competition.structure,
    };
    Object.assign(work.set, {
      name: input.name,
      description: input.description,
      venue: input.venue,
      startsAt: await readStart(input.startsAt, String(competition.eventId)),
      matchMinutes: input.matchMinutes,
      format: input.format,
      entryKind: input.entryKind,
      structure: input.structure,
      rules,
    } satisfies Partial<CompetitionDoc>);
    if (input.allowRepeatEntries !== competition.allowRepeatEntries) {
      work.set.allowRepeatEntries = input.allowRepeatEntries;
      await setExclusive(work, !input.allowRepeatEntries);
    }
    work.audit({
      action: "competition.updated",
      summary: input.name,
      before,
      after: {
        name: input.name,
        format: input.format,
        rules,
        structure: input.structure,
      },
    });
    return {};
  });
}

const sortKeys = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sortKeys)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.entries(value)
            .toSorted(([x], [y]) => x.localeCompare(y))
            .map(([key, item]) => [key, sortKeys(item)]),
        )
      : value;

async function setExclusive(work: Work, exclusive: boolean) {
  await duplicateGuard(() =>
    Entries.updateMany(
      { competitionId: work.competition._id },
      { $set: { exclusive } },
      { session: work.session },
    ),
  );
}

async function duplicateGuard<T>(write: () => Promise<T>) {
  try {
    return await write();
  } catch (error) {
    if ((error as { code?: number }).code === 11000)
      throw new AppError(
        "invalid",
        "Someone here is already registered in this competition.",
      );
    throw error;
  }
}

export async function setPublished(
  user: CurrentUser,
  input: z.infer<typeof publishSchema>,
) {
  return mutateCompetition(user, input.competitionId, "manage", (work) => {
    work.set.published = input.published;
    work.audit({
      action: input.published
        ? "competition.published"
        : "competition.unpublished",
      summary: work.competition.name,
    });
    return {};
  });
}

function requireNoDraw(work: Work) {
  if (work.matches.length)
    throw new AppError(
      "invalid",
      "Entries are fixed once the draw is made. Clear the draw first.",
    );
}

function requireKind(work: Work, kind: CompetitionDoc["entryKind"]) {
  if (work.competition.entryKind !== kind)
    throw new AppError(
      "invalid",
      "This competition takes a different kind of entry.",
    );
}

async function loadPeople(work: Work, ids: string[]) {
  const unique = [...new Set(ids)];
  const people = await Participants.find(
    {
      _id: { $in: unique.map(toId) },
      eventId: work.competition.eventId,
    },
    null,
    { session: work.session },
  ).lean();
  if (people.length !== unique.length)
    throw new AppError("missing", "Someone in this list was removed.");
  const gone = people.find((person) => person.status === "withdrawn");
  if (gone)
    throw new AppError("invalid", `${gone.name} has withdrawn from the event.`);
  // In the order they were chosen, which becomes the seeding.
  const order = new Map(unique.map((id, index) => [id, index]));
  return people.sort(
    (x, y) => order.get(String(x._id))! - order.get(String(y._id))!,
  );
}

const nextSeed = (work: Work) =>
  Math.max(0, ...work.entries.map((entry) => entry.seed)) + 1;

export async function addEntries(
  user: CurrentUser,
  input: z.infer<typeof addEntriesSchema>,
) {
  return mutateCompetition(
    user,
    input.competitionId,
    "manage",
    async (work) => {
      requireNoDraw(work);
      requireKind(work, "solo");
      const people = await loadPeople(work, input.participantIds);
      const seed = nextSeed(work);
      await duplicateGuard(() =>
        Entries.insertMany(
          people.map((person, index) => ({
            eventId: work.competition.eventId,
            competitionId: work.competition._id,
            participantIds: [person._id],
            seed: seed + index,
            exclusive: !work.competition.allowRepeatEntries,
          })),
          { session: work.session },
        ),
      );
      work.audit({
        action: "competition.entries",
        summary: `${work.competition.name}: added ${people.map((person) => person.name).join(", ")}`,
      });
      return { added: people.length };
    },
  );
}

export async function addPair(
  user: CurrentUser,
  input: z.infer<typeof addPairSchema>,
) {
  return mutateCompetition(
    user,
    input.competitionId,
    "manage",
    async (work) => {
      requireNoDraw(work);
      requireKind(work, "pair");
      const people = await loadPeople(work, input.participantIds);
      if (people.length !== 2)
        throw new AppError("invalid", "Choose two different people.");
      await duplicateGuard(() =>
        Entries.create(
          [
            {
              eventId: work.competition.eventId,
              competitionId: work.competition._id,
              label: input.label,
              participantIds: input.participantIds.map(toId),
              seed: nextSeed(work),
              exclusive: !work.competition.allowRepeatEntries,
            },
          ],
          { session: work.session },
        ),
      );
      work.audit({
        action: "competition.entries",
        summary: `${work.competition.name}: added ${people.map((person) => person.name).join(" & ")}`,
      });
      return {};
    },
  );
}

export async function addTeam(
  user: CurrentUser,
  input: z.infer<typeof addTeamSchema>,
) {
  return mutateCompetition(
    user,
    input.competitionId,
    "manage",
    async (work) => {
      requireNoDraw(work);
      requireKind(work, "team");
      const options = { session: work.session };
      const team = await Teams.findOne(
        { _id: toId(input.teamId), eventId: work.competition.eventId },
        null,
        options,
      ).lean();
      if (!team) throw new AppError("missing", "This team was removed.");
      const members = await Participants.find(
        { teamId: team._id, status: { $ne: "withdrawn" } },
        { _id: 1 },
        options,
      ).lean();
      if (!members.length)
        throw new AppError("invalid", `${team.name} has no members yet.`);
      await duplicateGuard(() =>
        Entries.create(
          [
            {
              eventId: work.competition.eventId,
              competitionId: work.competition._id,
              teamId: team._id,
              participantIds: members.map((member) => member._id),
              seed: nextSeed(work),
              exclusive: !work.competition.allowRepeatEntries,
            },
          ],
          options,
        ),
      );
      work.audit({
        action: "competition.entries",
        summary: `${work.competition.name}: added ${team.name}`,
      });
      return {};
    },
  );
}

export async function removeEntry(
  user: CurrentUser,
  input: z.infer<typeof removeEntrySchema>,
) {
  return mutateCompetition(
    user,
    input.competitionId,
    "manage",
    async (work) => {
      requireNoDraw(work);
      const { deletedCount } = await Entries.deleteOne(
        { _id: toId(input.entryId), competitionId: work.competition._id },
        { session: work.session },
      );
      if (!deletedCount)
        throw new AppError("missing", "This entry was already removed.");
      work.audit({
        action: "competition.entries",
        summary: `${work.competition.name}: removed ${work.nameOf(input.entryId)}`,
      });
      return {};
    },
  );
}

/** Saves a new seeding. Every entry must be listed once. */
export async function setSeedOrder(
  user: CurrentUser,
  input: z.infer<typeof seedOrderSchema>,
) {
  return mutateCompetition(
    user,
    input.competitionId,
    "manage",
    async (work) => {
      requireNoDraw(work);
      const known = work.entries.map((entry) => String(entry._id));
      if (known.toSorted().join() !== input.entryIds.toSorted().join())
        throw new AppError("conflict", "The entries changed. Try again.");
      await writeSeeds(work, input.entryIds);
      work.audit({
        action: "competition.seeds",
        summary: `${work.competition.name}: changed the seeding`,
      });
      return {};
    },
  );
}

async function writeSeeds(work: Work, entryIds: string[]) {
  const seeds = new Map(entryIds.map((id, index) => [id, index + 1]));
  for (const entry of work.entries) entry.seed = seeds.get(String(entry._id))!;
  work.entries.sort((x, y) => x.seed - y.seed);
  await Entries.bulkWrite(
    work.entries.map((entry) => ({
      updateOne: {
        filter: { _id: entry._id },
        update: { $set: { seed: entry.seed, group: entry.group } },
      },
    })),
    { session: work.session },
  );
}

function shuffled<T>(items: T[]) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export async function makeDraw(
  user: CurrentUser,
  input: z.infer<typeof drawSchema>,
) {
  return mutateCompetition(
    user,
    input.competitionId,
    "manage",
    async (work) => {
      requireNoDraw(work);
      const problem = drawProblem(work.data, work.entries.length);
      if (problem) throw new AppError("invalid", problem);

      const ids = work.entries.map((entry) => String(entry._id));
      const order = input.method === "random" ? shuffled(ids) : ids;
      for (const entry of work.entries)
        entry.seed = order.indexOf(String(entry._id)) + 1;
      const { matches, groups } = drawCompetition(
        work.data,
        work.entries.map(toEntryData),
      );
      for (const [group, members] of groups)
        for (const entry of work.entries)
          if (members.includes(String(entry._id))) entry.group = group;
      await writeSeeds(work, order);

      // Swiss pairs its first round through reconcile(), which needs a match
      // list that is not empty to run, so pair it here.
      work.matches =
        work.data.format === "swiss"
          ? reconcile(work.data, work.entries.map(toEntryData), []).matches.map(
              newRow,
            )
          : matches.map(newRow);
      work.set.status = "ready";
      work.set.tieDecisions = {};
      work.audit({
        action: "competition.draw",
        summary: `${work.competition.name}: ${input.method === "random" ? "random" : "seeded"} draw with ${order.length} entries`,
        after: order.map((id) => work.nameOf(id)),
      });
      return {};
    },
  );
}

function requireTypedName(work: Work, typed: string) {
  if (typed.trim() !== work.competition.name)
    throw new AppError(
      "invalid",
      "Type the name of the competition exactly to confirm.",
    );
}

/** Removes every match and score. Entries stay. */
export async function clearDraw(
  user: CurrentUser,
  input: z.infer<typeof typedConfirmSchema>,
) {
  return mutateCompetition(
    user,
    input.competitionId,
    "manage",
    async (work) => {
      requireTypedName(work, input.confirmName);
      work.audit({
        action: "competition.reset",
        summary: `${work.competition.name}: cleared the draw and all scores`,
        before: work.matches.filter(hasProgress).map(matchData),
      });
      work.matches = [];
      Object.assign(work.set, {
        status: "setup",
        tieDecisions: {},
        placements: [],
        confirmedAt: null,
      });
      for (const entry of work.entries) entry.group = null;
      await Entries.updateMany(
        { competitionId: work.competition._id },
        { $set: { group: null } },
        { session: work.session },
      );
      return {};
    },
    { confirmed: true },
  );
}

/** Settles a tie, or changes how one was settled. */
export async function decideTie(
  user: CurrentUser,
  input: z.infer<typeof decideTieSchema>,
) {
  return mutateCompetition(
    user,
    input.competitionId,
    "manage",
    (work) => {
      const state = [
        work.data,
        work.entries.map(toEntryData),
        work.matches.map(matchData),
      ] as const;
      const tie = [...reconcile(...state).ties, ...settledTies(...state)].find(
        (item) =>
          item.key === input.key && sameEntries(item.entryIds, input.entryIds),
      );
      if (!tie)
        throw new AppError(
          "conflict",
          "The results have changed, so this tie no longer exists.",
        );
      const orders = work.data.tieDecisions[input.key] ?? [];
      work.set.tieDecisions = {
        ...work.data.tieDecisions,
        [input.key]: [
          ...orders.filter((order) => !sameEntries(order, input.entryIds)),
          input.entryIds,
        ],
      };
      work.audit({
        action: "competition.tie",
        summary: `${tie.label}: ${input.entryIds.map((id) => work.nameOf(id)).join(", then ")}`,
      });
      return {};
    },
    input,
  );
}

/** Declares the results final. Only now do they earn championship points. */
export async function confirmResults(
  user: CurrentUser,
  input: z.infer<typeof competitionTargetSchema>,
) {
  return mutateCompetition(user, input.competitionId, "manage", (work) => {
    const order = computePlacements(
      work.data,
      work.entries.map(toEntryData),
      work.matches.map(matchData),
    );
    if (!order.complete)
      throw new AppError(
        "invalid",
        "Finish every match and settle open ties first.",
      );
    Object.assign(work.set, {
      status: "completed",
      placements: order.placements,
      confirmedAt: work.now,
    });
    work.audit({
      action: "competition.confirmed",
      summary: `${work.competition.name}: ${order.placements
        .filter((row) => row.place <= 3)
        .map((row) => `${row.place}. ${work.nameOf(row.entryId)}`)
        .join(", ")}`,
      after: order.placements,
    });
    return {};
  });
}

/** Gives every open match a time and place, round by round. */
export async function fillSchedule(
  user: CurrentUser,
  input: z.infer<typeof fillScheduleSchema>,
) {
  return mutateCompetition(
    user,
    input.competitionId,
    "manage",
    async (work) => {
      const start = await readStart(
        input.start,
        String(work.competition.eventId),
      );
      if (!start) throw new AppError("invalid", "Enter a start time.");
      const stages = ["group", "swiss", "round", "knockout"];
      const open = work.matches
        .filter(
          (match) =>
            match.status === "scheduled" && stages.includes(match.stage),
        )
        .sort(
          (x, y) =>
            stages.indexOf(x.stage) - stages.indexOf(y.stage) ||
            x.round - y.round ||
            Number(y.thirdPlace) - Number(x.thirdPlace) ||
            x.position - y.position ||
            (x.group ?? "").localeCompare(y.group ?? ""),
        );
      if (!open.length)
        throw new AppError("invalid", "There are no open matches to schedule.");

      work.set.matchMinutes = input.minutes;
      let slot = 0;
      let used = 0;
      let previous = "";
      for (const match of open) {
        // A round starts after the one before it. The final gets its own slot.
        const block = `${match.stage}:${match.round}:${match.stage === "knockout" && match.thirdPlace}`;
        if (used === input.venues.length || (previous && block !== previous)) {
          slot++;
          used = 0;
        }
        match.scheduledAt = new Date(
          start.getTime() + slot * input.minutes * 60_000,
        );
        match.venue = input.venues[used]!;
        used++;
        previous = block;
      }
      work.audit({
        action: "competition.scheduled",
        summary: `${work.competition.name}: scheduled ${open.length} matches`,
      });
      return { scheduled: open.length };
    },
  );
}

export async function deleteCompetition(
  user: CurrentUser,
  input: z.infer<typeof typedConfirmSchema>,
) {
  await connect();
  const _id = toId(input.competitionId);
  const scope = await Competitions.findById(_id).lean();
  if (!scope) throw new AppError("missing", "This competition was deleted.");
  const eventId = String(scope.eventId);
  authorize(user, "manage", { eventId, competitionId: input.competitionId });
  if (input.confirmName.trim() !== scope.name)
    throw new AppError(
      "invalid",
      "Type the name of the competition exactly to confirm.",
    );

  await inTransaction(async (session) => {
    const played = await Matches.find({ competitionId: _id }, null, {
      session,
    }).lean();
    await recordAudit(
      user,
      {
        action: "competition.deleted",
        summary: scope.name,
        eventId,
        competitionId: input.competitionId,
        before: {
          format: scope.format,
          rules: scope.rules,
          placements: scope.placements,
          matches: played.filter(hasProgress).map(matchData),
        },
      },
      session,
    );
    await Matches.deleteMany({ competitionId: _id }, { session });
    await Entries.deleteMany({ competitionId: _id }, { session });
    await Competitions.deleteOne({ _id }, { session });
    await Events.updateOne(
      { _id: scope.eventId },
      { $inc: { revision: 1 } },
      { session },
    );
  });
  return {};
}
