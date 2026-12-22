import "server-only";
import { cache } from "react";
import { PUBLIC_STATUSES, type EventStatus } from "@/lib/constants";
import type { Sport } from "@/sports";
import {
  computeLeaderboard,
  type LeaderboardRow,
} from "@/tournament/leaderboard";
import { connect } from "./db";
import { Events, type EventDoc } from "./models";
import { loadCompetitions, type CompetitionView } from "./views";

export interface PublicEvent {
  id: string;
  title: string;
  description: string;
  date: string;
  timezone: string;
  venue: string;
  status: EventStatus;
  sports: Sport[];
  display: EventDoc["display"];
}

export interface ChampionshipRow extends Omit<
  LeaderboardRow,
  "id" | "achievements"
> {
  id: string;
  name: string;
  detail: string;
  achievements: { competition: string; sport: Sport; place: number }[];
}

export interface Snapshot {
  /** Changes whenever a spectator could see something new. */
  revision: string;
  event: PublicEvent;
  competitions: CompetitionView[];
  /** Null when the event does not use a championship table. */
  leaderboard: ChampionshipRow[] | null;
  points: EventDoc["leaderboard"]["points"];
}

const featured = () => ({
  featured: true,
  status: { $in: [...PUBLIC_STATUSES] },
});

/** Whether this is the event on the public site. */
export const isShown = (event: Pick<EventDoc, "featured" | "status">) =>
  event.featured && PUBLIC_STATUSES.includes(event.status);

export const revisionOf = (event: Pick<EventDoc, "_id" | "revision">) =>
  `${event._id}.${event.revision}`;

export async function getRevision(): Promise<string> {
  await connect();
  const event = await Events.findOne(featured()).select("revision").lean();
  return event ? revisionOf(event) : "none";
}

// One loaded snapshot per server. A new revision replaces it, so however many
// people are watching, a change costs one round of queries.
let latest: { revision: string; data: Promise<Snapshot> } | null = null;

/** Everything the public site may show, or null when no event is public. */
export const getSnapshot = cache(async (): Promise<Snapshot | null> => {
  await connect();
  const event = await Events.findOne(featured()).lean();
  return event && snapshotOf(event);
});

/** The one loaded snapshot, or a new one when the event has moved on. */
export function snapshotOf(event: EventDoc): Promise<Snapshot> {
  const revision = revisionOf(event);
  if (latest?.revision !== revision) {
    const data = load(event, revision);
    latest = { revision, data };
    data.catch(() => {
      if (latest?.data === data) latest = null;
    });
  }
  return latest!.data;
}

async function load(event: EventDoc, revision: string): Promise<Snapshot> {
  const competitions = await loadCompetitions(String(event._id), true);
  return {
    revision,
    event: {
      id: String(event._id),
      title: event.title,
      description: event.description,
      date: event.date,
      timezone: event.timezone,
      venue: event.venue,
      status: event.status,
      sports: event.sports,
      display: event.display,
    },
    competitions,
    leaderboard: event.leaderboard.enabled
      ? championship(event.leaderboard, competitions)
      : null,
    points: event.leaderboard.points,
  };
}

export function championship(
  { mode, points }: EventDoc["leaderboard"],
  competitions: CompetitionView[],
): ChampionshipRow[] {
  const labels = new Map<string, { name: string; detail: string }>();
  const final = competitions.filter((item) => item.status === "completed");
  const rows = computeLeaderboard({
    scheme: points,
    mode,
    competitions: final.map((competition) => ({
      id: competition.id,
      placements: competition.placements,
      members: new Map(
        competition.entries.map((entry) => [
          entry.id,
          entry.people.flatMap((person) => {
            if (mode === "people") {
              labels.set(person.id, {
                name: person.name,
                detail: person.department,
              });
              return [person.id];
            }
            if (!person.department) return [];
            const key = person.department.toLowerCase();
            labels.set(key, { name: person.department, detail: "" });
            return [key];
          }),
        ]),
      ),
    })),
  });
  const byId = new Map(final.map((item) => [item.id, item]));
  return rows.map(({ achievements, ...row }) => ({
    ...row,
    ...labels.get(row.id)!,
    achievements: achievements
      .filter((item) => item.place <= 3)
      .map((item) => ({
        competition: byId.get(item.competitionId)!.name,
        sport: byId.get(item.competitionId)!.sport,
        place: item.place,
      })),
  }));
}
