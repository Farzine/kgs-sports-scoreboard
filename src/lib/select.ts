import type { CompetitionView, MatchView } from "@/server/views";
import { bySport } from "@/sports/types";

const time = (value: string | null) =>
  value ? Date.parse(value) : Number.MAX_SAFE_INTEGER;

export const allMatches = (competitions: CompetitionView[]) =>
  competitions.flatMap((competition) => competition.matches);

export const isBye = (match: MatchView) => match.result?.type === "bye";

/** The most important sport first, then whoever started first. */
export const liveMatches = (matches: MatchView[]) =>
  matches
    .filter((match) => match.status === "live")
    .sort((x, y) => bySport(x, y) || time(x.startedAt) - time(y.startedAt));

/** Matches that can be played next: everyone in them is known. */
export const nextMatches = (matches: MatchView[]) =>
  matches
    .filter(
      (match) =>
        match.status === "scheduled" && match.sides.every((side) => side.known),
    )
    .sort((x, y) => time(x.scheduledAt) - time(y.scheduledAt));

export const recentMatches = (matches: MatchView[]) =>
  matches
    .filter((match) => match.status === "completed" && !isBye(match))
    .sort(
      (x, y) => time(y.completedAt) - time(x.completedAt) || y.round - x.round,
    );

/** Played or still to come, in the order of the day. */
export const bySchedule = (matches: MatchView[]) =>
  matches
    .filter((match) => !isBye(match))
    .sort(
      (x, y) => time(x.scheduledAt) - time(y.scheduledAt) || x.round - y.round,
    );

export const sportPath = (competition: { sport: string; slug: string }) =>
  `/sports/${competition.sport}?competition=${competition.slug}`;
