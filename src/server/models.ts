import "server-only";
import mongoose, { Schema, type Model, type Types } from "mongoose";
import type { Format, Sport } from "@/sports";
import type { PointsScheme } from "@/tournament/leaderboard";
import type { Placement } from "@/tournament/placements";
import type { MatchData, Structure, TieDecisions } from "@/tournament/types";
import type { DisplaySection, EventStatus, Role } from "@/lib/constants";

export type Id = Types.ObjectId;

export interface EventDoc {
  _id: Id;
  slug: string;
  title: string;
  description: string;
  /** Calendar day in the event's timezone, e.g. "2026-12-30". */
  date: string;
  timezone: string;
  venue: string;
  status: EventStatus;
  /** The event the public site shows. At most one. */
  featured: boolean;
  sports: Sport[];
  leaderboard: {
    enabled: boolean;
    mode: "people" | "departments";
    points: PointsScheme;
  };
  display: {
    sections: DisplaySection[];
    seconds: number;
    message: string;
  };
  /** Goes up with every change a spectator could see. */
  revision: number;
}

export interface TeamDoc {
  _id: Id;
  eventId: Id;
  name: string;
}

export interface ParticipantDoc {
  _id: Id;
  eventId: Id;
  name: string;
  department: string;
  email: string;
  imageUrl: string;
  teamId: Id | null;
  status: "registered" | "confirmed" | "withdrawn";
}

export interface CompetitionDoc {
  _id: Id;
  eventId: Id;
  sport: Sport;
  name: string;
  slug: string;
  description: string;
  format: Format;
  entryKind: "solo" | "pair" | "team";
  allowRepeatEntries: boolean;
  rules: unknown;
  structure: Structure;
  tieDecisions: TieDecisions;
  status: "setup" | "ready" | "live" | "completed";
  published: boolean;
  venue: string;
  startsAt: Date | null;
  /** Planned length of one match, used to find clashes in the schedule. */
  matchMinutes: number;
  /** Filled when an organiser confirms the results as final. */
  placements: Placement[];
  confirmedAt: Date | null;
  revision: number;
  /** Used only on database servers without transactions. */
  lockedUntil: Date | null;
}

export interface EntryDoc {
  _id: Id;
  eventId: Id;
  competitionId: Id;
  /** Replaces the participants' names when set, e.g. a pair's nickname. */
  label: string;
  participantIds: Id[];
  teamId: Id | null;
  seed: number;
  group: string | null;
  /** The unique index applies to exclusive entries only. */
  exclusive: boolean;
}

export interface MatchDoc extends MatchData {
  _id: Id;
  eventId: Id;
  competitionId: Id;
  venue: string;
  note: string;
  scheduledAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  /** Goes up when players, score or status change. */
  version: number;
}

export interface AuditDoc {
  _id: Id;
  eventId: Id | null;
  competitionId: Id | null;
  matchId: Id | null;
  userId: Id | null;
  userName: string;
  action: string;
  summary: string;
  before: unknown;
  after: unknown;
  at: Date;
}

export interface UserDoc {
  _id: Id;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  eventIds: Id[];
  competitionIds: Id[];
  disabled: boolean;
}

export interface SessionDoc {
  _id: Id;
  tokenHash: string;
  userId: Id;
  expiresAt: Date;
}

export interface AttemptDoc {
  _id: Id;
  key: string;
  count: number;
  expiresAt: Date;
}

const id = Schema.Types.ObjectId;
const mixed = Schema.Types.Mixed;
const text = { type: String, default: "" };
const options = { timestamps: true, minimize: false } as const;

const eventSchema = new Schema<EventDoc>(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    description: text,
    date: { type: String, required: true },
    timezone: { type: String, required: true },
    venue: text,
    status: { type: String, required: true },
    featured: { type: Boolean, default: false },
    sports: [String],
    leaderboard: { type: mixed, required: true },
    display: { type: mixed, required: true },
    revision: { type: Number, default: 0 },
  },
  options,
);
eventSchema.index(
  { featured: 1 },
  { unique: true, partialFilterExpression: { featured: true } },
);

const teamSchema = new Schema<TeamDoc>(
  {
    eventId: { type: id, required: true },
    name: { type: String, required: true },
  },
  options,
);
teamSchema.index({ eventId: 1, name: 1 }, { unique: true });

const participantSchema = new Schema<ParticipantDoc>(
  {
    eventId: { type: id, required: true },
    name: { type: String, required: true },
    department: text,
    email: text,
    imageUrl: text,
    teamId: { type: id, default: null },
    status: { type: String, default: "registered" },
  },
  options,
);
participantSchema.index({ eventId: 1, name: 1 });
participantSchema.index(
  { eventId: 1, email: 1 },
  { unique: true, partialFilterExpression: { email: { $gt: "" } } },
);

const competitionSchema = new Schema<CompetitionDoc>(
  {
    eventId: { type: id, required: true },
    sport: { type: String, required: true },
    name: { type: String, required: true },
    slug: { type: String, required: true },
    description: text,
    format: { type: String, required: true },
    entryKind: { type: String, required: true },
    allowRepeatEntries: { type: Boolean, default: false },
    rules: { type: mixed, required: true },
    structure: { type: mixed, required: true },
    tieDecisions: { type: mixed, default: () => ({}) },
    status: { type: String, default: "setup" },
    published: { type: Boolean, default: false },
    venue: text,
    startsAt: { type: Date, default: null },
    matchMinutes: { type: Number, default: 15 },
    placements: { type: mixed, default: () => [] },
    confirmedAt: { type: Date, default: null },
    revision: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  options,
);
competitionSchema.index({ eventId: 1, slug: 1 }, { unique: true });

const entrySchema = new Schema<EntryDoc>(
  {
    eventId: { type: id, required: true },
    competitionId: { type: id, required: true },
    label: text,
    participantIds: [id],
    teamId: { type: id, default: null },
    seed: { type: Number, required: true },
    group: { type: String, default: null },
    exclusive: { type: Boolean, default: true },
  },
  options,
);
entrySchema.index({ competitionId: 1, seed: 1 });
entrySchema.index({ participantIds: 1 });
entrySchema.index({ eventId: 1 });
// One person can be in one entry per competition, alone or in a pair.
entrySchema.index(
  { competitionId: 1, participantIds: 1 },
  { unique: true, partialFilterExpression: { exclusive: true } },
);

const matchSchema = new Schema<MatchDoc>(
  {
    eventId: { type: id, required: true },
    competitionId: { type: id, required: true },
    key: { type: String, required: true },
    stage: { type: String, required: true },
    round: { type: Number, required: true },
    group: { type: String, default: null },
    position: { type: Number, required: true },
    thirdPlace: { type: Boolean, default: false },
    sides: { type: mixed, default: () => [] },
    field: { type: mixed, default: () => [] },
    status: { type: String, default: "scheduled" },
    score: { type: mixed, default: null },
    result: { type: mixed, default: null },
    venue: text,
    note: text,
    scheduledAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    version: { type: Number, default: 0 },
  },
  options,
);
matchSchema.index({ competitionId: 1, key: 1 }, { unique: true });
matchSchema.index({ eventId: 1, scheduledAt: 1 });

const auditSchema = new Schema<AuditDoc>(
  {
    eventId: { type: id, default: null },
    competitionId: { type: id, default: null },
    matchId: { type: id, default: null },
    userId: { type: id, default: null },
    userName: { type: String, required: true },
    action: { type: String, required: true },
    summary: { type: String, required: true },
    before: { type: mixed, default: null },
    after: { type: mixed, default: null },
    at: { type: Date, required: true },
  },
  { minimize: false },
);
auditSchema.index({ eventId: 1, at: -1 });
auditSchema.index({ matchId: 1, at: -1 });

const userSchema = new Schema<UserDoc>(
  {
    email: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, required: true },
    eventIds: [id],
    competitionIds: [id],
    disabled: { type: Boolean, default: false },
  },
  options,
);

const sessionSchema = new Schema<SessionDoc>({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: id, required: true, index: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

const attemptSchema = new Schema<AttemptDoc>({
  key: { type: String, required: true, unique: true },
  count: { type: Number, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

function model<T>(name: string, schema: Schema<T>): Model<T> {
  return (mongoose.models[name] as Model<T>) ?? mongoose.model<T>(name, schema);
}

export const Events = model("Event", eventSchema);
export const Teams = model("Team", teamSchema);
export const Participants = model("Participant", participantSchema);
export const Competitions = model("Competition", competitionSchema);
export const Entries = model("Entry", entrySchema);
export const Matches = model("Match", matchSchema);
export const Audits = model("Audit", auditSchema);
export const Users = model("User", userSchema);
export const Sessions = model("Session", sessionSchema);
export const Attempts = model("Attempt", attemptSchema);
