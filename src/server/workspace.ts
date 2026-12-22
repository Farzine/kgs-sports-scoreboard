import "server-only";
import { cache } from "react";
import { connect } from "./db";
import { can } from "./permissions";
import { requireWorkspace } from "./session";
import { loadCompetitions } from "./views";

/** The current event with all its competitions, drafts included. */
export const getDesk = cache(async () => {
  const { user, event } = await requireWorkspace();
  await connect();
  // requireWorkspace() only offers events this person may view.
  const competitions = await loadCompetitions(event.id, false);
  return {
    user,
    event,
    competitions,
    canManage: can(user, "manage", { eventId: event.id }),
    canScore: (competitionId: string) =>
      can(user, "score", { eventId: event.id, competitionId }),
  };
});
