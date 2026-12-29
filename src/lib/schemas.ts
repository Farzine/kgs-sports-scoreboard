import { z } from "zod";
import { EVENT_STATUSES, ROLES } from "./constants";
import { isTimeZone } from "./time";
import { sportSchema, formatSchema, structureSchema } from "@/tournament/types";

// Shared by the forms, which show the message next to the field, and by the
// services, which are the ones that enforce it.

export const idSchema = z
  .string()
  .regex(/^[0-9a-f]{24}$/i, "This item could not be found.");

export const participantFields = {
  name: z.string().trim().min(2, "Enter a name.").max(80),
  department: z.string().trim().max(60),
  /** Job title. */
  designation: z.string().trim().max(80),
  // The message depends on how far the value gets, so it is given twice.
  email: z.union(
    [z.literal(""), z.email("Enter a valid email address.")],
    "Enter a valid email address.",
  ),
  imageUrl: z.union(
    [
      z.literal(""),
      z.url({ protocol: /^https$/, error: "Use a full https:// link." }),
    ],
    "Use a full https:// link.",
  ),
  status: z.enum(["registered", "confirmed", "withdrawn"]),
};

export const eventFields = {
  title: z.string().trim().min(2, "Enter a title.").max(80),
  description: z.string().trim().max(500),
  date: z.iso.date("Enter the date of the event."),
  timezone: z.string().refine(isTimeZone, "Choose a timezone from the list."),
  venue: z.string().trim().max(80),
  status: z.enum(EVENT_STATUSES),
  sports: z.array(sportSchema).min(1, "Choose at least one sport."),
};

export const competitionFields = {
  name: z.string().trim().min(2, "Enter a name.").max(80),
  description: z.string().trim().max(500),
  /** One place, or several with commas between them. */
  venue: z.string().trim().max(200),
  /** Wall clock in the event's timezone, or empty. */
  startsAt: z.string().max(16),
  matchMinutes: z.number("Enter the minutes.").int().min(1).max(480),
  format: formatSchema,
  entryKind: z.enum(["solo", "pair", "team"]),
  allowRepeatEntries: z.boolean(),
  structure: structureSchema,
};

export const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(200);

export const accountFields = {
  name: z.string().trim().min(2, "Enter a name.").max(80),
  role: z.enum(ROLES),
  eventIds: z.array(idSchema).max(100),
  competitionIds: z.array(idSchema).max(500),
};
export const emailSchema = z.email("Enter a valid email address.").max(200);
