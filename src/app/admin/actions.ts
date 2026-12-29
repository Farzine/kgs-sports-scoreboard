"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { action, toFailure, type ActionResult } from "@/server/action";
import { signIn, signOut } from "@/server/auth";
import * as competitions from "@/server/competitions";
import { correctCsv, correctCsvSchema } from "@/server/correct-csv";
import * as events from "@/server/events";
import * as matches from "@/server/matches";
import * as participants from "@/server/participants";
import * as users from "@/server/users";
import {
  clientAddress,
  EVENT_COOKIE,
  SESSION_COOKIE,
  setSession,
} from "@/server/session";
import { idSchema } from "@/server/records";

// Every function here can be called by anyone who can reach the site.
// action() checks the session and the input, the service checks permission.

const credentials = z.object({
  email: z.string().max(200),
  password: z.string().max(200),
  next: z.string().max(300).default(""),
});

export async function signInAction(
  _: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  let next = "/admin";
  try {
    const input = credentials.parse(Object.fromEntries(form));
    const { token, expiresAt } = await signIn(
      input.email,
      input.password,
      await clientAddress(),
    );
    await setSession(token, expiresAt);
    // Only paths inside the admin area, never another site.
    if (/^\/admin(\/[\w\-/]*)?(\?[\w\-=&]*)?$/.test(input.next))
      next = input.next;
  } catch (error) {
    return toFailure(error);
  }
  redirect(next);
}

export async function signOutAction() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await signOut(token);
  jar.delete(SESSION_COOKIE);
  redirect("/admin/login");
}

export async function changePasswordAction(
  input: z.input<typeof users.changePasswordSchema>,
) {
  return action(users.changePasswordSchema, input, users.changePassword);
}

export async function chooseEventAction(eventId: string) {
  return action(idSchema, eventId, async (_, id) => {
    (await cookies()).set(EVENT_COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/admin",
      maxAge: 60 * 60 * 24 * 90,
    });
    return {};
  });
}

// Events

export async function createEventAction(
  input: z.input<typeof events.createEventSchema>,
) {
  return action(events.createEventSchema, input, events.createEvent);
}

export async function updateEventAction(
  input: z.input<typeof events.updateEventSchema>,
) {
  return action(events.updateEventSchema, input, events.updateEvent);
}

export async function featureEventAction(
  input: z.input<typeof events.eventTargetSchema>,
) {
  return action(events.eventTargetSchema, input, events.featureEvent);
}

export async function deleteEventAction(
  input: z.input<typeof events.eventTargetSchema>,
) {
  return action(events.eventTargetSchema, input, events.deleteEvent);
}

export async function updateDisplayAction(
  input: z.input<typeof events.displaySchema>,
) {
  return action(events.displaySchema, input, events.updateDisplay);
}

// Participants

export async function createParticipantAction(
  input: z.input<typeof participants.createParticipantSchema>,
) {
  return action(
    participants.createParticipantSchema,
    input,
    participants.createParticipant,
  );
}

export async function updateParticipantAction(
  input: z.input<typeof participants.updateParticipantSchema>,
) {
  return action(
    participants.updateParticipantSchema,
    input,
    participants.updateParticipant,
  );
}

export async function deleteParticipantAction(
  input: z.input<typeof participants.participantTargetSchema>,
) {
  return action(
    participants.participantTargetSchema,
    input,
    participants.deleteParticipant,
  );
}

export async function importParticipantsAction(
  input: z.input<typeof participants.importSchema>,
) {
  return action(
    participants.importSchema,
    input,
    participants.importParticipants,
  );
}

export async function correctCsvAction(
  input: z.input<typeof correctCsvSchema>,
) {
  return action(correctCsvSchema, input, correctCsv);
}

export async function createTeamAction(
  input: z.input<typeof participants.createTeamSchema>,
) {
  return action(participants.createTeamSchema, input, participants.createTeam);
}

export async function renameTeamAction(
  input: z.input<typeof participants.updateTeamSchema>,
) {
  return action(participants.updateTeamSchema, input, participants.renameTeam);
}

export async function deleteTeamAction(
  input: z.input<typeof participants.teamTargetSchema>,
) {
  return action(participants.teamTargetSchema, input, participants.deleteTeam);
}

// Competitions

export async function createCompetitionAction(
  input: z.input<typeof competitions.createCompetitionSchema>,
) {
  return action(
    competitions.createCompetitionSchema,
    input,
    competitions.createCompetition,
  );
}

export async function updateCompetitionAction(
  input: z.input<typeof competitions.updateCompetitionSchema>,
) {
  return action(
    competitions.updateCompetitionSchema,
    input,
    competitions.updateCompetition,
  );
}

export async function setPublishedAction(
  input: z.input<typeof competitions.publishSchema>,
) {
  return action(competitions.publishSchema, input, competitions.setPublished);
}

export async function addEntriesAction(
  input: z.input<typeof competitions.addEntriesSchema>,
) {
  return action(competitions.addEntriesSchema, input, competitions.addEntries);
}

export async function addPairAction(
  input: z.input<typeof competitions.addPairSchema>,
) {
  return action(competitions.addPairSchema, input, competitions.addPair);
}

export async function addTeamAction(
  input: z.input<typeof competitions.addTeamSchema>,
) {
  return action(competitions.addTeamSchema, input, competitions.addTeam);
}

export async function removeEntryAction(
  input: z.input<typeof competitions.removeEntrySchema>,
) {
  return action(
    competitions.removeEntrySchema,
    input,
    competitions.removeEntry,
  );
}

export async function setSeedOrderAction(
  input: z.input<typeof competitions.seedOrderSchema>,
) {
  return action(competitions.seedOrderSchema, input, competitions.setSeedOrder);
}

export async function makeDrawAction(
  input: z.input<typeof competitions.drawSchema>,
) {
  return action(competitions.drawSchema, input, competitions.makeDraw);
}

export async function clearDrawAction(
  input: z.input<typeof competitions.typedConfirmSchema>,
) {
  return action(competitions.typedConfirmSchema, input, competitions.clearDraw);
}

export async function decideTieAction(
  input: z.input<typeof competitions.decideTieSchema>,
) {
  return action(competitions.decideTieSchema, input, competitions.decideTie);
}

export async function confirmResultsAction(
  input: z.input<typeof competitions.competitionTargetSchema>,
) {
  return action(
    competitions.competitionTargetSchema,
    input,
    competitions.confirmResults,
  );
}

export async function fillScheduleAction(
  input: z.input<typeof competitions.fillScheduleSchema>,
) {
  return action(
    competitions.fillScheduleSchema,
    input,
    competitions.fillSchedule,
  );
}

export async function deleteCompetitionAction(
  input: z.input<typeof competitions.typedConfirmSchema>,
) {
  return action(
    competitions.typedConfirmSchema,
    input,
    competitions.deleteCompetition,
  );
}

// Matches

export async function startMatchAction(
  input: z.input<typeof matches.matchTargetSchema>,
) {
  return action(matches.matchTargetSchema, input, matches.startMatch);
}

export async function saveScoreAction(
  input: z.input<typeof matches.saveScoreSchema>,
) {
  return action(matches.saveScoreSchema, input, matches.saveScore);
}

export async function saveEntryAction(
  input: z.input<typeof matches.saveEntrySchema>,
) {
  return action(matches.saveEntrySchema, input, matches.saveEntry);
}

export async function finalizeMatchAction(
  input: z.input<typeof matches.finalizeSchema>,
) {
  return action(matches.finalizeSchema, input, matches.finalizeMatch);
}

export async function awardWalkoverAction(
  input: z.input<typeof matches.walkoverSchema>,
) {
  return action(matches.walkoverSchema, input, matches.awardWalkover);
}

export async function correctMatchAction(
  input: z.input<typeof matches.correctSchema>,
) {
  return action(matches.correctSchema, input, matches.correctMatch);
}

export async function reopenMatchAction(
  input: z.input<typeof matches.matchTargetSchema>,
) {
  return action(matches.matchTargetSchema, input, matches.reopenMatch);
}

export async function resetMatchAction(
  input: z.input<typeof matches.matchTargetSchema>,
) {
  return action(matches.matchTargetSchema, input, matches.resetMatch);
}

export async function restoreMatchAction(
  input: z.input<typeof matches.restoreSchema>,
) {
  return action(matches.restoreSchema, input, matches.restoreMatch);
}

export async function scheduleMatchAction(
  input: z.input<typeof matches.scheduleSchema>,
) {
  return action(matches.scheduleSchema, input, matches.scheduleMatch);
}

export async function swapPlayersAction(
  input: z.input<typeof matches.swapSchema>,
) {
  return action(matches.swapSchema, input, matches.swapPlayers);
}

export async function addExtraMatchAction(
  input: z.input<typeof matches.extraMatchSchema>,
) {
  return action(matches.extraMatchSchema, input, matches.addExtraMatch);
}

export async function removeExtraMatchAction(
  input: z.input<typeof matches.matchTargetSchema>,
) {
  return action(matches.matchTargetSchema, input, matches.removeExtraMatch);
}

// Users

export async function createUserAction(
  input: z.input<typeof users.createUserSchema>,
) {
  return action(users.createUserSchema, input, users.createUser);
}

export async function updateUserAction(
  input: z.input<typeof users.updateUserSchema>,
) {
  return action(users.updateUserSchema, input, users.updateUser);
}
