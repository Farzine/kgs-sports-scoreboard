import "server-only";
import { Types } from "mongoose";
import { sports } from "@/sports";
import type { CompetitionData, EntryData, MatchData } from "@/tournament/types";
import type {
  CompetitionDoc,
  EntryDoc,
  MatchDoc,
  ParticipantDoc,
  TeamDoc,
} from "./models";

export { idSchema } from "@/lib/schemas";

export const toId = (value: string) => new Types.ObjectId(value);

export interface MatchRow extends MatchData {
  id: string;
  venue: string;
  note: string;
  scheduledAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  version: number;
}

/** The part of a match that decides results. Changing it raises the version. */
export function matchData(match: MatchData): MatchData {
  return {
    key: match.key,
    stage: match.stage,
    round: match.round,
    group: match.group,
    position: match.position,
    thirdPlace: match.thirdPlace,
    sides: match.sides.map(({ source, entryId, fixed }) => ({
      source,
      entryId,
      ...(fixed && { fixed }),
    })),
    field: match.field.map(({ entryId, data, version }) => ({
      entryId,
      data,
      version,
    })),
    status: match.status,
    score: match.score ?? null,
    result: match.result
      ? { outcome: match.result.outcome, type: match.result.type }
      : null,
  };
}

export function toMatchRow(doc: MatchDoc): MatchRow {
  return {
    ...matchData(doc),
    id: String(doc._id),
    venue: doc.venue,
    note: doc.note,
    scheduledAt: doc.scheduledAt,
    startedAt: doc.startedAt,
    completedAt: doc.completedAt,
    version: doc.version,
  };
}

export function toCompetitionData(doc: CompetitionDoc): CompetitionData {
  return {
    sport: doc.sport,
    format: doc.format,
    // Rules added after a competition was created fall back to the default.
    rules: { ...sports[doc.sport].defaultRules, ...(doc.rules as object) },
    // Older competitions do not have these settings.
    structure: {
      ...doc.structure,
      elimination: doc.structure.elimination ?? "single",
      autoGroups: doc.structure.autoGroups ?? false,
    },
    tieDecisions: doc.tieDecisions ?? {},
  };
}

export const toEntryData = (doc: EntryDoc): EntryData => ({
  id: String(doc._id),
  seed: doc.seed,
  group: doc.group,
});

/** What an entry is called: its label, its team, or the people in it. */
export function entryName(
  entry: Pick<EntryDoc, "label" | "participantIds" | "teamId">,
  people: Map<string, Pick<ParticipantDoc, "name">>,
  teams: Map<string, Pick<TeamDoc, "name">>,
) {
  if (entry.label) return entry.label;
  const team = entry.teamId && teams.get(String(entry.teamId));
  if (team) return team.name;
  return (
    entry.participantIds
      .map((id) => people.get(String(id))?.name)
      .filter(Boolean)
      .join(" & ") || "Unknown"
  );
}

export const byId = <T extends { _id: unknown }>(docs: T[]) =>
  new Map(docs.map((doc) => [String(doc._id), doc]));
