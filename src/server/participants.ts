import "server-only";
import { z } from "zod";
import { PARTICIPANT_COLUMNS } from "@/lib/constants";
import { parseCsv, toCsv } from "@/lib/csv";
import { participantFields } from "@/lib/schemas";
import { recordAudit } from "./audit";
import type { CurrentUser } from "./auth";
import { connect, inTransaction } from "./db";
import { AppError } from "./errors";
import {
  Competitions,
  Entries,
  Participants,
  Teams,
  type ParticipantDoc,
} from "./models";
import { touchEvent } from "./mutate";
import { authorize, can } from "./permissions";
import { byId, idSchema, toId } from "./records";

const fields = participantFields;
const statusSchema = fields.status;
export const createParticipantSchema = z.object({
  eventId: idSchema,
  ...fields,
});
export const updateParticipantSchema = z.object({
  participantId: idSchema,
  ...fields,
});
export const participantTargetSchema = z.object({ participantId: idSchema });
export const importSchema = z.object({
  eventId: idSchema,
  text: z.string().max(500_000, "This file is too large."),
  /** Where each row stood in the person's file, if the text was corrected. */
  lines: z.array(z.number()).max(2000).optional(),
});
/** One person in a CSV file. */
export const importRowSchema = z.object({
  name: fields.name,
  department: fields.department,
  email: fields.email,
  team: z.string().trim().max(60),
  status: statusSchema,
});
export const createTeamSchema = z.object({
  eventId: idSchema,
  name: z.string().trim().min(2, "Enter a name.").max(60),
});
export const updateTeamSchema = z.object({
  teamId: idSchema,
  name: createTeamSchema.shape.name,
});
export const teamTargetSchema = z.object({ teamId: idSchema });

export interface ParticipantRow {
  id: string;
  name: string;
  department: string;
  email: string;
  imageUrl: string;
  teamId: string | null;
  team: string;
  status: ParticipantDoc["status"];
  competitions: { id: string; name: string }[];
}

export interface TeamRow {
  id: string;
  name: string;
  members: number;
}

export async function listParticipants(user: CurrentUser, eventId: string) {
  authorize(user, "view", { eventId });
  await connect();
  const scope = { eventId: toId(eventId) };
  const [people, teams, entries, competitions] = await Promise.all([
    Participants.find(scope).sort({ name: 1 }).lean(),
    Teams.find(scope).sort({ name: 1 }).lean(),
    Entries.find(scope).select("participantIds competitionId").lean(),
    Competitions.find(scope).select("name").lean(),
  ]);
  const teamNames = byId(teams);
  const competitionNames = byId(competitions);
  const joined = new Map<string, Set<string>>();
  for (const entry of entries)
    for (const person of entry.participantIds) {
      const set = joined.get(String(person)) ?? new Set();
      joined.set(String(person), set.add(String(entry.competitionId)));
    }

  return {
    participants: people.map((person): ParticipantRow => ({
      id: String(person._id),
      name: person.name,
      department: person.department,
      // Addresses are for the people who run the event.
      email: can(user, "manage", { eventId }) ? person.email : "",
      imageUrl: person.imageUrl,
      teamId: person.teamId && String(person.teamId),
      team: teamNames.get(String(person.teamId))?.name ?? "",
      status: person.status,
      competitions: [...(joined.get(String(person._id)) ?? [])].map((id) => ({
        id,
        name: competitionNames.get(id)?.name ?? "",
      })),
    })),
    teams: teams.map((team): TeamRow => ({
      id: String(team._id),
      name: team.name,
      members: people.filter(
        (person) => String(person.teamId) === String(team._id),
      ).length,
    })),
  };
}

async function guardUnique<T>(message: string, write: () => Promise<T>) {
  try {
    return await write();
  } catch (error) {
    if ((error as { code?: number }).code === 11000)
      throw new AppError("invalid", message);
    throw error;
  }
}
const EMAIL_TAKEN = "Another participant already uses this email address.";

async function checkTeam(eventId: string, teamId: string | null) {
  if (!teamId) return null;
  const _id = toId(teamId);
  if (!(await Teams.exists({ _id, eventId: toId(eventId) })))
    throw new AppError("missing", "This team was removed.");
  return _id;
}

export async function createParticipant(
  user: CurrentUser,
  { eventId, teamId, ...input }: z.infer<typeof createParticipantSchema>,
) {
  authorize(user, "manage", { eventId });
  await connect();
  const team = await checkTeam(eventId, teamId);
  return inTransaction(async (session) => {
    const [person] = await guardUnique(EMAIL_TAKEN, () =>
      Participants.create(
        [
          {
            ...input,
            email: input.email.toLowerCase(),
            teamId: team,
            eventId: toId(eventId),
          },
        ],
        { session },
      ),
    );
    await recordAudit(
      user,
      { action: "participant.created", summary: input.name, eventId },
      session,
    );
    await touchEvent(eventId, session);
    return { id: String(person!._id) };
  });
}

async function findPerson(participantId: string) {
  await connect();
  const person = await Participants.findById(toId(participantId)).lean();
  if (!person) throw new AppError("missing", "This person was removed.");
  return person;
}

export async function updateParticipant(
  user: CurrentUser,
  { participantId, teamId, ...input }: z.infer<typeof updateParticipantSchema>,
) {
  const before = await findPerson(participantId);
  const eventId = String(before.eventId);
  authorize(user, "manage", { eventId });
  const team = await checkTeam(eventId, teamId);
  const after = { ...input, email: input.email.toLowerCase(), teamId: team };
  return inTransaction(async (session) => {
    await guardUnique(EMAIL_TAKEN, () =>
      Participants.updateOne({ _id: before._id }, { $set: after }, { session }),
    );
    await recordAudit(
      user,
      {
        action: "participant.updated",
        summary: input.name,
        eventId,
        before: {
          name: before.name,
          department: before.department,
          email: before.email,
          status: before.status,
        },
        after: {
          name: input.name,
          department: input.department,
          email: after.email,
          status: input.status,
        },
      },
      session,
    );
    await touchEvent(eventId, session);
    return {};
  });
}

/** Only people who are in no competition can be deleted. */
export async function deleteParticipant(
  user: CurrentUser,
  { participantId }: z.infer<typeof participantTargetSchema>,
) {
  const person = await findPerson(participantId);
  const eventId = String(person.eventId);
  authorize(user, "manage", { eventId });
  return inTransaction(async (session) => {
    const entry = await Entries.exists({ participantIds: person._id }).session(
      session ?? null,
    );
    if (entry)
      throw new AppError(
        "invalid",
        `${person.name} is entered in a competition. Remove that entry, or set the status to withdrawn.`,
      );
    await Participants.deleteOne({ _id: person._id }, { session });
    await recordAudit(
      user,
      {
        action: "participant.deleted",
        summary: person.name,
        eventId,
        before: { name: person.name, department: person.department },
      },
      session,
    );
    await touchEvent(eventId, session);
    return {};
  });
}

export async function importParticipants(
  user: CurrentUser,
  { eventId, text, lines: numbers }: z.infer<typeof importSchema>,
) {
  authorize(user, "manage", { eventId });
  await connect();
  const [header, ...lines] = parseCsv(text);
  const columns = header?.map((cell) => cell.trim().toLowerCase()) ?? [];
  if (!columns.includes("name"))
    throw new AppError(
      "invalid",
      "The first line must name the columns, including “name”. Optional columns: department, email, team, status.",
    );
  if (lines.length > 2000)
    throw new AppError("invalid", "Import at most 2000 people at a time.");

  return inTransaction(async (session) => {
    const scope = { eventId: toId(eventId) };
    const [people, teams] = [
      await Participants.find(scope, null, { session }).lean(),
      await Teams.find(scope, null, { session }).lean(),
    ];
    const personKey = (name: string, department: string) =>
      `${name}|${department}`.toLowerCase();
    const emails = new Set(people.map((person) => person.email));
    const known = new Set(
      people.map((person) => personKey(person.name, person.department)),
    );
    const teamIds = new Map(
      teams.map((team) => [team.name.toLowerCase(), team._id]),
    );
    const skipped: string[] = [];
    const added: object[] = [];

    for (const [index, line] of lines.entries()) {
      const cell = (name: (typeof PARTICIPANT_COLUMNS)[number]) =>
        line[columns.indexOf(name)]?.trim() ?? "";
      const row = importRowSchema.safeParse({
        name: cell("name"),
        department: cell("department"),
        email: cell("email").toLowerCase(),
        team: cell("team"),
        status: cell("status").toLowerCase() || "registered",
      });
      const where = `Line ${numbers?.[index] ?? index + 2}`;
      if (!row.success) {
        skipped.push(`${where}: ${row.error.issues[0]!.message}`);
        continue;
      }
      const { name, department, email, team, status } = row.data;
      const key = personKey(name, department);
      if ((email && emails.has(email)) || known.has(key)) {
        skipped.push(`${where}: ${name} is already registered.`);
        continue;
      }
      if (email) emails.add(email);
      known.add(key);
      if (team && !teamIds.has(team.toLowerCase())) {
        const [created] = await Teams.create([{ ...scope, name: team }], {
          session,
        });
        teamIds.set(team.toLowerCase(), created!._id);
      }
      added.push({
        ...scope,
        name,
        department,
        email,
        status,
        teamId: teamIds.get(team.toLowerCase()) ?? null,
      });
    }

    if (added.length) {
      await Participants.insertMany(added, { session });
      await recordAudit(
        user,
        {
          action: "participant.imported",
          summary: `${added.length} ${added.length === 1 ? "person" : "people"} from a CSV file`,
          eventId,
        },
        session,
      );
      await touchEvent(eventId, session);
    }
    return { added: added.length, skipped };
  });
}

export async function exportParticipants(user: CurrentUser, eventId: string) {
  authorize(user, "manage", { eventId });
  const { participants } = await listParticipants(user, eventId);
  return toCsv([
    [...PARTICIPANT_COLUMNS, "competitions"],
    ...participants.map((person) => [
      person.name,
      person.department,
      person.email,
      person.team,
      person.status,
      person.competitions.map((competition) => competition.name).join("; "),
    ]),
  ]);
}

const TEAM_TAKEN = "A team with this name already exists.";

export async function createTeam(
  user: CurrentUser,
  { eventId, name }: z.infer<typeof createTeamSchema>,
) {
  authorize(user, "manage", { eventId });
  return inTransaction(async (session) => {
    await guardUnique(TEAM_TAKEN, () =>
      Teams.create([{ eventId: toId(eventId), name }], { session }),
    );
    await recordAudit(
      user,
      { action: "participant.team", summary: `Added team ${name}`, eventId },
      session,
    );
    return {};
  });
}

async function findTeam(teamId: string) {
  await connect();
  const team = await Teams.findById(toId(teamId)).lean();
  if (!team) throw new AppError("missing", "This team was removed.");
  return team;
}

export async function renameTeam(
  user: CurrentUser,
  { teamId, name }: z.infer<typeof updateTeamSchema>,
) {
  const team = await findTeam(teamId);
  const eventId = String(team.eventId);
  authorize(user, "manage", { eventId });
  return inTransaction(async (session) => {
    await guardUnique(TEAM_TAKEN, () =>
      Teams.updateOne({ _id: team._id }, { $set: { name } }, { session }),
    );
    await recordAudit(
      user,
      {
        action: "participant.team",
        summary: `Renamed team ${team.name} to ${name}`,
        eventId,
      },
      session,
    );
    await touchEvent(eventId, session);
    return {};
  });
}

export async function deleteTeam(
  user: CurrentUser,
  { teamId }: z.infer<typeof teamTargetSchema>,
) {
  const team = await findTeam(teamId);
  const eventId = String(team.eventId);
  authorize(user, "manage", { eventId });
  return inTransaction(async (session) => {
    if (await Entries.exists({ teamId: team._id }).session(session ?? null))
      throw new AppError(
        "invalid",
        `${team.name} is entered in a competition. Remove that entry first.`,
      );
    await Participants.updateMany(
      { teamId: team._id },
      { $set: { teamId: null } },
      { session },
    );
    await Teams.deleteOne({ _id: team._id }, { session });
    await recordAudit(
      user,
      {
        action: "participant.team",
        summary: `Deleted team ${team.name}`,
        eventId,
      },
      session,
    );
    await touchEvent(eventId, session);
    return {};
  });
}
