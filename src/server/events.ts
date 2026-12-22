import "server-only";
import { z } from "zod";
import {
  DISPLAY_SECTIONS,
  EVENT_STATUS_LABELS,
  PUBLIC_STATUSES,
} from "@/lib/constants";
import { eventFields } from "@/lib/schemas";
import { recordAudit } from "./audit";
import type { CurrentUser } from "./auth";
import { connect, inTransaction } from "./db";
import { AppError } from "./errors";
import {
  Competitions,
  Events,
  Participants,
  Teams,
  Users,
  type EventDoc,
} from "./models";
import { authorize } from "./permissions";
import { idSchema, toId } from "./records";
import { uniqueSlug } from "./slug";

const points = z.number().min(0).max(1000);

export const createEventSchema = z.object(eventFields);
export const updateEventSchema = z.object({
  eventId: idSchema,
  ...eventFields,
});
export const eventTargetSchema = z.object({ eventId: idSchema });
export const leaderboardSchema = eventTargetSchema.extend({
  enabled: z.boolean(),
  mode: z.enum(["people", "departments"]),
  points: z.object({
    first: points,
    second: points,
    third: points,
    participation: points,
  }),
});
export const displaySchema = eventTargetSchema.extend({
  sections: z
    .array(z.enum(DISPLAY_SECTIONS))
    .min(1, "Choose at least one section."),
  seconds: z.number().int().min(5).max(120),
  message: z.string().trim().max(160),
});

export interface EventRow extends Omit<EventDoc, "_id"> {
  id: string;
}

const toRow = ({ _id, ...event }: EventDoc): EventRow => ({
  id: String(_id),
  slug: event.slug,
  title: event.title,
  description: event.description,
  date: event.date,
  timezone: event.timezone,
  venue: event.venue,
  status: event.status,
  featured: event.featured,
  sports: event.sports,
  leaderboard: event.leaderboard,
  display: event.display,
  revision: event.revision,
});

/** Events the signed-in person may open, newest first. */
export async function listEvents(user: CurrentUser): Promise<EventRow[]> {
  await connect();
  const query =
    user.role === "super_admin"
      ? {}
      : { _id: { $in: user.eventIds.map(toId) } };
  const events = await Events.find(query).sort({ date: -1, _id: -1 }).lean();
  return events.map(toRow);
}

export async function createEvent(
  user: CurrentUser,
  input: z.infer<typeof createEventSchema>,
) {
  authorize(user, "system");
  await connect();
  const slug = await uniqueSlug(input.title, async (slug) =>
    Boolean(await Events.exists({ slug })),
  );
  return inTransaction(async (session) => {
    const [event] = await Events.create(
      [
        {
          ...input,
          slug,
          leaderboard: {
            enabled: true,
            mode: "people",
            points: { first: 10, second: 7, third: 5, participation: 1 },
          },
          display: {
            sections: [...DISPLAY_SECTIONS],
            seconds: 12,
            message: "",
          },
        },
      ],
      { session },
    );
    const id = String(event!._id);
    await recordAudit(
      user,
      { action: "event.created", summary: input.title, eventId: id },
      session,
    );
    return { id };
  });
}

async function change(
  user: CurrentUser,
  eventId: string,
  action: string,
  set: Partial<EventDoc>,
  summary: (event: EventDoc) => string,
) {
  authorize(user, "manage", { eventId });
  return inTransaction(async (session) => {
    const before = await Events.findOneAndUpdate(
      { _id: toId(eventId) },
      { $set: set, $inc: { revision: 1 } },
      { session, returnDocument: "before" },
    ).lean();
    if (!before) throw new AppError("missing", "This event was deleted.");
    const keys = Object.keys(set) as (keyof EventDoc)[];
    await recordAudit(
      user,
      {
        action,
        summary: summary(before),
        eventId,
        before: Object.fromEntries(keys.map((key) => [key, before[key]])),
        after: set,
      },
      session,
    );
    return {};
  });
}

export async function updateEvent(
  user: CurrentUser,
  { eventId, ...input }: z.infer<typeof updateEventSchema>,
) {
  authorize(user, "manage", { eventId });
  await connect();
  const inUse = await Competitions.findOne({
    eventId: toId(eventId),
    sport: { $nin: input.sports },
  })
    .select("name")
    .lean();
  if (inUse)
    throw new AppError(
      "invalid",
      `${inUse.name} still uses a sport you switched off. Delete that competition first.`,
    );
  return change(
    user,
    eventId,
    "event.updated",
    input,
    () => `${input.title} (${EVENT_STATUS_LABELS[input.status]})`,
  );
}

/** Chooses the event the public site shows. */
export async function featureEvent(
  user: CurrentUser,
  { eventId }: z.infer<typeof eventTargetSchema>,
) {
  authorize(user, "system");
  return inTransaction(async (session) => {
    const event = await Events.findById(toId(eventId), null, {
      session,
    }).lean();
    if (!event) throw new AppError("missing", "This event was deleted.");
    if (!PUBLIC_STATUSES.includes(event.status))
      throw new AppError(
        "invalid",
        "Set the event to upcoming, live or completed before showing it.",
      );
    await Events.updateMany(
      { featured: true },
      { $set: { featured: false }, $inc: { revision: 1 } },
      { session },
    );
    await Events.updateOne(
      { _id: event._id },
      { $set: { featured: true }, $inc: { revision: 1 } },
      { session },
    );
    await recordAudit(
      user,
      { action: "event.featured", summary: event.title, eventId },
      session,
    );
    return {};
  });
}

export const updateLeaderboard = (
  user: CurrentUser,
  { eventId, ...leaderboard }: z.infer<typeof leaderboardSchema>,
) =>
  change(
    user,
    eventId,
    "event.leaderboard",
    { leaderboard },
    () => "Changed the championship points",
  );

export const updateDisplay = (
  user: CurrentUser,
  { eventId, ...display }: z.infer<typeof displaySchema>,
) =>
  change(
    user,
    eventId,
    "event.display",
    { display },
    () => "Changed the TV display",
  );

/** Removes an event that never got any competitions. Others are archived. */
export async function deleteEvent(
  user: CurrentUser,
  { eventId }: z.infer<typeof eventTargetSchema>,
) {
  authorize(user, "system");
  return inTransaction(async (session) => {
    const _id = toId(eventId);
    const event = await Events.findById(_id, null, { session }).lean();
    if (!event) throw new AppError("missing", "This event was deleted.");
    if (await Competitions.exists({ eventId: _id }).session(session ?? null))
      throw new AppError(
        "invalid",
        "This event has competitions. Archive it instead.",
      );
    await Participants.deleteMany({ eventId: _id }, { session });
    await Teams.deleteMany({ eventId: _id }, { session });
    await Events.deleteOne({ _id }, { session });
    await Users.updateMany(
      { eventIds: _id },
      { $pull: { eventIds: _id } },
      { session },
    );
    await recordAudit(
      user,
      { action: "event.deleted", summary: event.title },
      session,
    );
    return {};
  });
}
