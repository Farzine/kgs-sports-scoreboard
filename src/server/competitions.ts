import "server-only";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { isField, sports } from "@/sports";
import { competitionFields } from "@/lib/schemas";
import { fromLocalInput } from "@/lib/time";
import {
  arrangedGroups,
  drawCompetition,
  drawProblem,
  groupName,
  groupOrder,
  pairsProblem,
  suggestedGroups,
} from "@/tournament/draw";
import { joinMatches, leaveMatches } from "@/tournament/change";
import { computePlacements } from "@/tournament/placements";
import { reconcile, settledTies } from "@/tournament/reconcile";
import {
  groupCut,
  groupPlan,
  hasProgress,
  isByeMatch,
  sameEntries,
  sportSchema,
  type GroupCut,
  type MatchData,
} from "@/tournament/types";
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
  type CompetitionDoc,
  type EntryDoc,
} from "./models";
import { mutateCompetition, newRow, type Work } from "./mutate";
import { authorize } from "./permissions";
import { idSchema, matchData, toEntryData, toId } from "./records";
import { firstStart, isOpen, planTimes, splitVenues } from "./schedule";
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
const joinFields = {
  /** Straight into this group. Otherwise it is the smallest one. */
  group: z.number().int().min(0).max(15).optional(),
  /** The organiser has seen which scores this clears. */
  confirmed: z.boolean().default(false),
};
export const addEntriesSchema = competitionTargetSchema.extend({
  /** People who each get their own entry. */
  participantIds: z
    .array(idSchema)
    .min(1, "Choose at least one person.")
    .max(500),
  ...joinFields,
});
export const addPairSchema = competitionTargetSchema.extend({
  participantIds: z.array(idSchema).length(2, "Choose two people."),
  label: z.string().trim().max(60),
  ...joinFields,
});
export const addTeamSchema = addEntriesSchema.extend({
  label: z.string().trim().min(2, "Enter a name for the team.").max(60),
});
export const removeEntrySchema = competitionTargetSchema.extend({
  entryId: idSchema,
  confirmed: z.boolean().default(false),
});
export const seedOrderSchema = competitionTargetSchema.extend({
  entryIds: z.array(idSchema).max(500),
});
export const arrangeGroupsSchema = competitionTargetSchema.extend({
  /** Everyone in their group, in order. The first list is group A. */
  groups: z.array(z.array(idSchema).max(500)).min(1).max(16),
  /** Only for groups and a final, where every round has new groups. */
  round: z.number().int().min(1).max(20).optional(),
});
export const drawSchema = competitionTargetSchema.extend({
  method: z.enum(["random", "seeded", "manual"]),
  /** Who meets in the first round, for a draw by hand. Null is a bye. */
  pairs: z
    .array(z.tuple([idSchema.nullable(), idSchema.nullable()]))
    .max(512)
    .optional(),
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
  structure,
}: Pick<CompetitionDoc, "sport" | "format" | "entryKind" | "structure">) {
  if (!sports[sport].formats.includes(format))
    throw new AppError(
      "invalid",
      `${sports[sport].name} cannot be played in this format.`,
    );
  if (structure.elimination === "double" && !sports[sport].doubleElimination)
    throw new AppError(
      "invalid",
      `${sports[sport].name} has no double elimination.`,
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
    if (input.structure.autoGroups)
      input.structure.groupCount = work.matches.length
        ? work.data.structure.groupCount
        : suggestedGroups(
            work.entries.length,
            input.structure.qualifiersPerGroup,
          );
    const same = (x: unknown, y: unknown) =>
      JSON.stringify(sortKeys(x)) === JSON.stringify(sortKeys(y));

    const shapeChanged =
      input.format !== competition.format ||
      !same(input.structure, work.data.structure);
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

    if (
      input.format !== competition.format ||
      (input.format === "groups_knockout" &&
        (input.structure.groupCount !== competition.structure.groupCount ||
          (input.structure.autoGroups && !work.data.structure.autoGroups)))
    )
      // Groups arranged for the old number no longer fit.
      await Entries.updateMany(
        { competitionId: competition._id, group: { $ne: null } },
        { $set: { group: null } },
        { session: work.session },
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
    const moved = Number(work.set.startsAt) !== Number(competition.startsAt);
    const timesChanged =
      moved ||
      input.venue !== competition.venue ||
      input.matchMinutes !== competition.matchMinutes;
    if (timesChanged && !work.matches.some(hasProgress))
      await planTimes(work, work.matches.filter(isOpen), {
        ...(moved && { start: await firstStart(work) }),
        ...(input.venue !== competition.venue && {
          venues: splitVenues(input.venue),
        }),
      });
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
      "The draw is already made. Clear the draw first.",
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

interface Newcomer {
  participantIds: EntryDoc["participantIds"];
  label?: string;
}

/**
 * Enters them. Groups stay as they are, and after the draw they get their
 * matches while everyone else keeps theirs.
 */
async function enter(
  work: Work,
  newcomers: Newcomer[],
  group: number | undefined,
) {
  const letters = await groupsFor(work, newcomers.length, group);
  const seed = nextSeed(work);
  const added = await duplicateGuard(() =>
    Entries.insertMany(
      newcomers.map((newcomer, index) => ({
        ...newcomer,
        eventId: work.competition.eventId,
        competitionId: work.competition._id,
        seed: seed + index,
        group: letters[index],
        exclusive: !work.competition.allowRepeatEntries,
      })),
      { session: work.session },
    ),
  );
  if (!work.matches.length) {
    work.entries.push(...added.map((entry) => entry.toObject()));
    return;
  }
  let matches: MatchData[] = work.matches;
  for (const entry of added) {
    work.entries.push(entry.toObject());
    const next = joinMatches(
      work.data,
      work.entries.map(toEntryData),
      matches,
      String(entry._id),
    );
    if (typeof next === "string") throw new AppError("invalid", next);
    matches = next;
  }
  await replaceMatches(work, matches);
}

/** Saves the matches of a changed draw. Times of the others stay. */
async function replaceMatches(work: Work, next: MatchData[]) {
  if (work.entries.length < 2)
    throw new AppError(
      "invalid",
      "At least two entries have to stay. Clear the draw to start again.",
    );
  // A Swiss that has begun goes on, also with fewer players than planned.
  const problem =
    work.data.format !== "swiss" &&
    drawProblem(work.data, work.entries.map(toEntryData));
  if (problem) throw new AppError("invalid", problem);

  const before = work.matches;
  const byKey = new Map(next.map((match) => [match.key, match]));
  const isGone = (row: MatchData) => {
    const match = byKey.get(row.key);
    return !match || !hasProgress(match);
  };
  const lost = before.filter(
    (row) =>
      hasProgress(row) &&
      (isGone(row) ||
        row.field.some(
          ({ entryId, version }) =>
            version > 0 &&
            !byKey.get(row.key)!.field.some((item) => item.entryId === entryId),
        )),
  );
  for (const row of lost) {
    work.lost.push(work.describe(row));
    work.audit({
      action: "match.cleared",
      summary: `Cleared because the entries changed. ${work.describe(row)}`,
      matchId: row.id,
      before: matchData(row),
    });
  }

  const openKeys = (matches: MatchData[]) =>
    matches
      .filter(isOpen)
      .map((match) => match.key)
      .toSorted()
      .join();
  const rows = new Map(before.map((row) => [row.key, row]));
  const replan =
    !before.some(hasProgress) && openKeys(before) !== openKeys(next);
  work.matches = next.map((match) => {
    const row = rows.get(match.key);
    if (!row || isByeMatch(row) !== isByeMatch(match)) return newRow(match);
    if (hasProgress(row) && isGone(row))
      return {
        ...newRow(match),
        scheduledAt: row.scheduledAt,
        venue: row.venue,
      };
    return { ...row, ...matchData(match) };
  });
  if (replan) await planTimes(work, work.matches.filter(isOpen));
}

export async function addEntries(
  user: CurrentUser,
  input: z.input<typeof addEntriesSchema>,
) {
  const { competitionId, participantIds, ...options } =
    addEntriesSchema.parse(input);
  return mutateCompetition(
    user,
    competitionId,
    "manage",
    async (work) => {
      requireKind(work, "solo");
      const people = await loadPeople(work, participantIds);
      await enter(
        work,
        people.map((person) => ({ participantIds: [person._id] })),
        options.group,
      );
      work.audit({
        action: "competition.entries",
        summary: `${work.competition.name}: added ${people.map((person) => person.name).join(", ")}`,
      });
      return { added: people.length };
    },
    options,
  );
}

/** The groups there are, whether they are arranged or only shown so far. */
function shownGroups(work: Work) {
  const cut = groupCut(work.data);
  return arrangedGroups(
    work.entries.map(toEntryData),
    cut ? cut.groups[0]! : work.data.structure.groupCount,
  );
}

/** From now on everyone stays in the group that the organiser sees. */
async function keepGroups(work: Work) {
  const groups = shownGroups(work);
  if (!groupCut(work.data))
    work.set.structure = { ...work.data.structure, autoGroups: false };
  for (const [name, ids] of groups)
    for (const entry of work.entries)
      if (ids.includes(String(entry._id))) entry.group = name;
  await writeSeeds(
    work,
    work.entries.map((entry) => String(entry._id)),
  );
  return groups;
}

/** While there is only one group, their number follows that of the entries. */
function fitGroups(work: Work, count: number) {
  const { structure } = work.data;
  if (
    !structure.autoGroups ||
    work.matches.length ||
    (work.entries.length > 0 && structure.groupCount > 1)
  )
    return false;
  work.set.structure = {
    ...structure,
    groupCount: suggestedGroups(count, structure.qualifiersPerGroup),
  };
  return true;
}

/** The letter of the group for each of so many newcomers. */
async function groupsFor(
  work: Work,
  count: number,
  index: number | undefined,
): Promise<(string | null)[]> {
  const { format } = work.data;
  const cut = groupCut(work.data);
  const drawn = work.matches.length > 0;
  const nobody = Array.from({ length: count }, () => null);
  if (!cut && format !== "groups_knockout") {
    if (index !== undefined)
      throw new AppError("invalid", "This competition has no groups.");
    return drawn && format === "round_robin" ? nobody.map(() => "A") : nobody;
  }
  if (
    index === undefined &&
    !drawn &&
    (cut ||
      fitGroups(work, work.entries.length + count) ||
      !work.entries.length)
  )
    return nobody;

  const groups = await keepGroups(work);
  const size = cut?.size ?? Infinity;
  if (index === undefined)
    return nobody.map(() => {
      const [letter, members] = [...groups].reduce((x, y) =>
        y[1].length < x[1].length ? y : x,
      );
      if (members.length >= size)
        throw new AppError(
          "invalid",
          "Every group is full. Add a group first, or remove somebody.",
        );
      members.push("");
      return letter;
    });

  const letter = groupName(index);
  const members = groups.get(letter);
  if (!members)
    throw new AppError("conflict", "This group is no longer there. Try again.");
  const room = Math.max(0, size - members.length);
  if (count > room)
    throw new AppError(
      "invalid",
      room
        ? `Group ${letter} has room for ${room} more.`
        : `Group ${letter} is full.`,
    );
  return nobody.map(() => letter);
}

export async function addPair(
  user: CurrentUser,
  input: z.input<typeof addPairSchema>,
) {
  const { competitionId, participantIds, label, ...options } =
    addPairSchema.parse(input);
  return mutateCompetition(
    user,
    competitionId,
    "manage",
    async (work) => {
      requireKind(work, "pair");
      const people = await loadPeople(work, participantIds);
      if (people.length !== 2)
        throw new AppError("invalid", "Choose two different people.");
      await enter(
        work,
        [{ label, participantIds: people.map((person) => person._id) }],
        options.group,
      );
      work.audit({
        action: "competition.entries",
        summary: `${work.competition.name}: added ${people.map((person) => person.name).join(" & ")}`,
      });
      return {};
    },
    options,
  );
}

export async function addTeam(
  user: CurrentUser,
  input: z.input<typeof addTeamSchema>,
) {
  const { competitionId, participantIds, label, ...options } =
    addTeamSchema.parse(input);
  return mutateCompetition(
    user,
    competitionId,
    "manage",
    async (work) => {
      requireKind(work, "team");
      const taken = work.entries.some(
        (entry) =>
          work.nameOf(String(entry._id)).toLowerCase() === label.toLowerCase(),
      );
      if (taken)
        throw new AppError("invalid", `There is already a team ${label}.`);
      const people = await loadPeople(work, participantIds);
      await enter(
        work,
        [{ label, participantIds: people.map((person) => person._id) }],
        options.group,
      );
      work.audit({
        action: "competition.entries",
        summary: `${work.competition.name}: added ${label} (${people.map((person) => person.name).join(", ")})`,
      });
      return {};
    },
    options,
  );
}

/** After the draw their matches go too, and everyone else keeps theirs. */
export async function removeEntry(
  user: CurrentUser,
  input: z.input<typeof removeEntrySchema>,
) {
  const { competitionId, entryId, confirmed } = removeEntrySchema.parse(input);
  return mutateCompetition(
    user,
    competitionId,
    "manage",
    async (work) => {
      const index = work.entries.findIndex(
        (entry) => String(entry._id) === entryId,
      );
      if (index === -1)
        throw new AppError("missing", "This entry was already removed.");
      if (
        work.data.format === "groups_knockout" &&
        !fitGroups(work, work.entries.length - 1)
      )
        await keepGroups(work);
      await Entries.deleteOne(
        { _id: toId(entryId), competitionId: work.competition._id },
        { session: work.session },
      );
      work.entries.splice(index, 1);
      if (work.matches.length) {
        const next = leaveMatches(
          work.data,
          work.entries.map(toEntryData),
          work.matches,
          entryId,
        );
        if (typeof next === "string") throw new AppError("invalid", next);
        await replaceMatches(work, next);
      }
      work.audit({
        action: "competition.entries",
        summary: `${work.competition.name}: removed ${work.nameOf(entryId)}`,
      });
      return {};
    },
    { confirmed },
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

/**
 * Saves who is in which group and in what order, and how many groups there are.
 * After the draw the matches are made again, until the first score is entered.
 */
export async function arrangeGroups(
  user: CurrentUser,
  { competitionId, groups, round = 1 }: z.infer<typeof arrangeGroupsSchema>,
) {
  return mutateCompetition(user, competitionId, "manage", async (work) => {
    const cut = groupCut(work.data);
    if (cut) return arrangeRound(work, cut, round, groups);
    if (work.data.format !== "groups_knockout")
      throw new AppError("invalid", "This competition has no groups.");
    if (work.matches.some(hasProgress))
      throw new AppError(
        "invalid",
        "Groups cannot change once a match has started.",
      );
    const known = work.entries.map((entry) => String(entry._id));
    if (known.toSorted().join() !== groups.flat().toSorted().join())
      throw new AppError("conflict", "The entries changed. Try again.");

    work.set.structure = {
      ...work.data.structure,
      groupCount: groups.length,
      autoGroups: false,
    };
    for (const entry of work.entries)
      entry.group = groupName(
        groups.findIndex((members) => members.includes(String(entry._id))),
      );
    await writeSeeds(work, groupOrder(groups));

    if (work.matches.length) await drawAgain(work);
    work.audit({
      action: "competition.groups",
      summary: `${work.competition.name}: arranged ${groups.length} ${groups.length === 1 ? "group" : "groups"}`,
      after: groups.map((members) => members.map((id) => work.nameOf(id))),
    });
    return {};
  });
}

/** Makes the matches for the groups as they are now. Nobody has played yet. */
async function drawAgain(work: Work) {
  const entries = work.entries.map(toEntryData);
  const problem = drawProblem(work.data, entries);
  if (problem) throw new AppError("invalid", problem);
  // Times stay when players only change places. With other matches than
  // before, everything is planned again.
  const rows = new Map(work.matches.map((row) => [row.key, row]));
  work.matches = [
    ...drawCompetition(work.data, entries).matches.map((match) => ({
      ...(rows.get(match.key) ?? newRow(match)),
      ...match,
    })),
    ...work.matches.filter((match) => match.stage === "extra"),
  ];
  if (
    work.matches.length !== rows.size ||
    work.matches.some((match) => !rows.has(match.key))
  )
    await planTimes(work, work.matches.filter(isOpen));
  work.set.tieDecisions = {};
}

/** Another number of groups in round 1, and no more later than can be filled. */
function withGroups(cut: GroupCut, count: number): GroupCut {
  const groups = [count];
  for (const planned of cut.groups.slice(1)) {
    const next = Math.min(
      planned,
      groupPlan({ ...cut, groups: [...groups, planned] }).at(-1)!.most,
    );
    if (next < 2) break;
    groups.push(next);
  }
  return { ...cut, groups };
}

/** Changes who drives in which group of a round that has not started. */
async function arrangeRound(
  work: Work,
  cut: GroupCut,
  round: number,
  groups: string[][],
) {
  const rows = work.matches.filter((match) => match.round === round);
  if (rows.some(hasProgress))
    throw new AppError(
      "invalid",
      "Groups cannot change once somebody in this round has a result.",
    );
  const known =
    round === 1
      ? work.entries.map((entry) => String(entry._id))
      : [
          ...new Set(
            rows.flatMap((row) => row.field.map((slot) => slot.entryId)),
          ),
        ];
  const count = rows.length
    ? new Set(rows.map((row) => row.group)).size
    : cut.groups[0]!;
  const resized = groups.length !== count;
  if (!sameEntries(known, groups.flat()) || (resized && round !== 1))
    throw new AppError("conflict", "The groups changed. Try again.");
  if (resized) {
    if (groups.length < 2)
      throw new AppError("invalid", "At least two groups have to stay.");
    if (groups.some(({ length }) => length > cut.size))
      throw new AppError(
        "invalid",
        `At most ${cut.size} players can be in a group.`,
      );
    work.set.structure = {
      ...work.data.structure,
      cut: withGroups(cut, groups.length),
    };
  } else if (rows.length) {
    const most =
      round === 1 ? cut.size : Math.ceil(known.length / groups.length);
    if (groups.some(({ length }) => length < 2 || length > most))
      throw new AppError(
        "invalid",
        `Each group needs from 2 to ${most} players.`,
      );
    const slots = new Map(
      rows.flatMap((row) => row.field.map((slot) => [slot.entryId, slot])),
    );
    for (const row of rows) {
      const index = groups.findIndex((_, i) => groupName(i) === row.group);
      // A final has no letter and nobody to swap with.
      row.field = (groups[index] ?? groups[0]!).map((id) => slots.get(id)!);
    }
  }
  if (round === 1) {
    for (const entry of work.entries)
      entry.group = groupName(
        groups.findIndex((members) => members.includes(String(entry._id))),
      );
    await writeSeeds(work, groupOrder(groups));
    if (resized && rows.length) await drawAgain(work);
  }
  work.audit({
    action: "competition.groups",
    summary: `${work.competition.name}: arranged the groups of round ${round}`,
    after: groups.map((members) => members.map((id) => work.nameOf(id))),
  });
  return {};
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
      // A random draw starts again. The other one keeps the arranged groups.
      if (input.method === "random")
        for (const entry of work.entries) entry.group = null;
      const problem = drawProblem(work.data, work.entries.map(toEntryData));
      if (problem) throw new AppError("invalid", problem);

      const ids = work.entries.map((entry) => String(entry._id));
      const pairs = input.method === "manual" ? (input.pairs ?? []) : undefined;
      const wrong = pairs && pairsProblem(work.data.format, ids, pairs);
      if (wrong) throw new AppError("conflict", wrong);
      const order = input.method === "random" ? shuffled(ids) : ids;
      for (const entry of work.entries)
        entry.seed = order.indexOf(String(entry._id)) + 1;
      const { matches, groups } = drawCompetition(
        work.data,
        work.entries.map(toEntryData),
        pairs,
      );
      for (const [group, members] of groups)
        for (const entry of work.entries)
          if (members.includes(String(entry._id))) entry.group = group;
      await writeSeeds(work, order);

      // Swiss pairs its first round through reconcile(), which needs a match
      // list that is not empty to run, so pair it here.
      work.matches =
        work.data.format === "swiss" && !pairs
          ? reconcile(work.data, work.entries.map(toEntryData), []).matches.map(
              newRow,
            )
          : matches.map(newRow);
      work.set.status = "ready";
      work.set.tieDecisions = {};
      work.audit({
        action: "competition.draw",
        summary: `${work.competition.name}: ${pairs ? "manual" : input.method} draw with ${order.length} entries`,
        after: pairs
          ? pairs.map((pair) =>
              pair.map((id) => (id ? work.nameOf(id) : "Bye")).join(" v "),
            )
          : order.map((id) => work.nameOf(id)),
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
      // Groups that were put together by hand are part of the entries.
      if (
        groupCut(work.data) ||
        (work.data.format === "groups_knockout" &&
          !work.data.structure.autoGroups)
      )
        return {};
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

/** Declares the results final. Only now is there a champion. */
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
      const open = work.matches.filter(isOpen);
      if (!open.length)
        throw new AppError("invalid", "There are no open matches to schedule.");

      work.set.matchMinutes = input.minutes;
      await planTimes(work, open, { start, venues: input.venues });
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
