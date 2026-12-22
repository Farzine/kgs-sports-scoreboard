import "server-only";
import type { ClientSession } from "mongoose";
import { z } from "zod";
import type { CurrentUser } from "./auth";
import { connect } from "./db";
import { Audits, Competitions, type AuditDoc } from "./models";
import { authorize, can } from "./permissions";
import { idSchema, toId } from "./records";

export interface AuditInput {
  action: string;
  summary: string;
  eventId?: string | null;
  competitionId?: string | null;
  matchId?: string | null;
  before?: unknown;
  after?: unknown;
}

const optionalId = (value?: string | null) => (value ? toId(value) : null);

export async function recordAudit(
  user: Pick<CurrentUser, "id" | "name"> | null,
  input: AuditInput,
  session?: ClientSession,
) {
  await Audits.create(
    [
      {
        action: input.action,
        summary: input.summary,
        eventId: optionalId(input.eventId),
        competitionId: optionalId(input.competitionId),
        matchId: optionalId(input.matchId),
        before: input.before ?? null,
        after: input.after ?? null,
        userId: optionalId(user?.id),
        userName: user?.name ?? "System",
        at: new Date(),
      },
    ],
    { session },
  );
}

export interface AuditRow {
  id: string;
  action: string;
  summary: string;
  userName: string;
  at: string;
  before: unknown;
  after: unknown;
  matchId: string | null;
  competitionId: string | null;
}

const toRow = (doc: AuditDoc): AuditRow => ({
  id: String(doc._id),
  action: doc.action,
  summary: doc.summary,
  userName: doc.userName,
  at: doc.at.toISOString(),
  before: JSON.parse(JSON.stringify(doc.before ?? null)),
  after: JSON.parse(JSON.stringify(doc.after ?? null)),
  matchId: doc.matchId && String(doc.matchId),
  competitionId: doc.competitionId && String(doc.competitionId),
});

export const auditFilterSchema = z.object({
  kind: z.enum(["all", "match", "competition", "participant", "event", "user"]),
  person: z.string().trim().max(80).default(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

const PAGE = 50;
const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function listAudit(
  user: CurrentUser,
  eventId: string,
  filter: z.infer<typeof auditFilterSchema>,
) {
  authorize(user, "view", { eventId });
  await connect();
  // Account and sign-in entries belong to no event and need a super admin.
  const scope =
    user.role === "super_admin"
      ? { $in: [toId(eventId), null] }
      : toId(eventId);
  const query = {
    eventId: scope,
    ...(filter.kind !== "all" && {
      action: new RegExp(`^${escapeRegExp(filter.kind)}\\.`),
    }),
    ...(filter.person && {
      userName: new RegExp(escapeRegExp(filter.person), "i"),
    }),
  };
  const [docs, total] = await Promise.all([
    Audits.find(query)
      .sort({ at: -1, _id: -1 })
      .skip((filter.page - 1) * PAGE)
      .limit(PAGE)
      .lean(),
    Audits.countDocuments(query),
  ]);
  const competitions = await Competitions.find({
    _id: { $in: docs.map((doc) => doc.competitionId) },
  })
    .select("name")
    .lean();
  const names = new Map(
    competitions.map(({ _id, name }) => [String(_id), name]),
  );
  const rows = docs.map((doc) => ({
    ...toRow(doc),
    competition: names.get(String(doc.competitionId)) ?? "",
  }));
  // Email addresses are for organisers only, in old entries as well.
  if (!can(user, "manage", { eventId }))
    for (const row of rows)
      for (const state of [row.before, row.after])
        if (state && typeof state === "object" && "email" in state)
          delete state.email;
  return { rows, total, pages: Math.ceil(total / PAGE) };
}

/** History of one match, newest first. The caller has checked access. */
export async function matchHistory(matchId: string) {
  idSchema.parse(matchId);
  const docs = await Audits.find({ matchId: toId(matchId) })
    .sort({ at: -1, _id: -1 })
    .limit(100)
    .lean();
  return docs.map(toRow);
}
