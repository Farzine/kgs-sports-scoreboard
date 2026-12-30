import "server-only";
import { fromLocalInput } from "@/lib/time";
import { planMatches, type Booked } from "@/tournament/schedule";
import { matchNumbers } from "@/tournament/numbers";
import { isByeMatch, type MatchData } from "@/tournament/types";
import { Competitions, Entries, Events, Matches } from "./models";
import type { Work } from "./mutate";
import type { MatchRow } from "./records";

/** Without a start of its own, a competition begins at this time of the event. */
const FIRST_MATCH = "10:00";
const STAGES = ["group", "swiss", "round", "knockout"];

/** Still to be played, by somebody. */
export const isOpen = (match: MatchData) =>
  match.status === "scheduled" &&
  STAGES.includes(match.stage) &&
  !isByeMatch(match);

/** "Table 1, Table 2" means that two matches can run side by side. */
export function splitVenues(text: string) {
  const names = text
    .split(",")
    .map((name) => name.trim().slice(0, 60))
    .filter(Boolean);
  return names.length ? [...new Set(names)] : [""];
}

/** The tables in use, or else those from the settings. */
function venuesOf({ competition, set, matches }: Work) {
  const used = matches
    .filter((match) => match.scheduledAt && match.stage !== "extra")
    .map((match) => match.venue)
    .filter(Boolean);
  return used.length
    ? [...new Set(used)].sort((x, y) =>
        x.localeCompare(y, undefined, { numeric: true }),
      )
    : splitVenues(set.venue ?? competition.venue);
}

/** From the settings. */
export async function firstStart({ competition, set, session }: Work) {
  const own = set.startsAt === undefined ? competition.startsAt : set.startsAt;
  if (own) return own;
  const event = await Events.findById(competition.eventId, null, { session })
    .select("date timezone")
    .lean();
  return fromLocalInput(`${event!.date}T${FIRST_MATCH}`, event!.timezone)!;
}

/** What the rest of the event still has planned. */
async function busyElsewhere(work: Work): Promise<Booked[]> {
  const { competition, session } = work;
  const rows = await Matches.find(
    {
      eventId: competition.eventId,
      competitionId: { $ne: competition._id },
      status: { $ne: "completed" },
      scheduledAt: { $ne: null },
    },
    null,
    { session },
  ).lean();
  if (!rows.length) return [];
  const others = { $in: [...new Set(rows.map((row) => row.competitionId))] };
  const lengths = new Map(
    (
      await Competitions.find({ _id: others }, null, { session })
        .select("matchMinutes")
        .lean()
    ).map((item) => [String(item._id), item.matchMinutes]),
  );
  const people = new Map(
    (
      await Entries.find({ competitionId: others }, null, { session })
        .select("participantIds")
        .lean()
    ).map((entry) => [String(entry._id), entry.participantIds.map(String)]),
  );
  return rows.map((row) => ({
    start: +row.scheduledAt!,
    end:
      +row.scheduledAt! +
      (lengths.get(String(row.competitionId)) ?? 0) * 60_000,
    venue: row.venue,
    people: idsOf(row).flatMap((id) => people.get(id) ?? []),
  }));
}

const idsOf = (match: MatchData) =>
  [...match.sides, ...match.field].flatMap((slot) => slot.entryId ?? []);

/** Gives these matches a time and a place, round by round. */
export async function planTimes(
  work: Work,
  rows: MatchRow[],
  options: { start?: Date; venues?: string[] } = {},
) {
  const venues = options.venues ?? venuesOf(work);
  // Planning again keeps the first time there is.
  const times = work.matches.flatMap((match) =>
    match.scheduledAt && match.stage !== "extra" ? [+match.scheduledAt] : [],
  );
  const start =
    options.start ??
    (times.length ? new Date(Math.min(...times)) : await firstStart(work));
  const people = new Map(
    work.entries.map((entry) => [
      String(entry._id),
      entry.participantIds.map(String),
    ]),
  );
  // Where the matches have numbers, they are played in that order.
  const numbers = matchNumbers(work.competition.sport, work.matches);
  const numberOf = (match: MatchRow) => numbers.get(match.key) ?? 0;
  const sorted = rows.toSorted(
    (x, y) =>
      STAGES.indexOf(x.stage) - STAGES.indexOf(y.stage) ||
      numberOf(x) - numberOf(y) ||
      x.round - y.round ||
      Number(y.thirdPlace) - Number(x.thirdPlace) ||
      x.position - y.position ||
      (x.group ?? "").localeCompare(y.group ?? ""),
  );
  const plan = planMatches(
    sorted.map((match) => ({
      // The final gets its own time, after the match for third place.
      block: numbers.has(match.key)
        ? match.key.replace(/-M\d+$/, "")
        : `${match.stage}:${match.round}:${match.thirdPlace}`,
      people: idsOf(match).flatMap((id) => people.get(id) ?? []),
    })),
    {
      start: +start,
      minutes: work.set.matchMinutes ?? work.competition.matchMinutes,
      venues,
      busy: await busyElsewhere(work),
    },
  );
  for (const [index, match] of sorted.entries()) {
    match.scheduledAt = new Date(plan[index]!.start);
    match.venue = plan[index]!.venue;
  }
}

/**
 * Matches that have just been made get their time by themselves: all of them
 * after a draw, later the next round or the second match of a final.
 */
export async function planNewMatches(work: Work) {
  const fresh = work.matches.filter(
    (match) => !match.id && !match.scheduledAt && isOpen(match),
  );
  if (!fresh.length) return;
  const before = work.matches.filter(
    (match) => match.id && match.stage !== "extra",
  );
  if (!before.length) return planTimes(work, fresh);
  // After a late change of the entries, open matches can come after them.
  const isLater = (match: MatchRow) => {
    const stage = STAGES.indexOf(match.stage);
    return (
      isOpen(match) &&
      match.scheduledAt !== null &&
      fresh.some(
        (item) =>
          stage > STAGES.indexOf(item.stage) ||
          (stage === STAGES.indexOf(item.stage) && match.round > item.round),
      )
    );
  };
  const later = before.filter(isLater);
  const timesOf = (rows: MatchRow[]) =>
    rows.flatMap((match) => (match.scheduledAt ? [+match.scheduledAt] : []));
  const times = timesOf(before);
  // An organiser who took all times away does without them.
  if (!times.length) return;
  const { matchMinutes } = work.competition;
  const step = 5 * 60_000;
  const start = Math.max(
    // Without an earlier match, they take the place of the first later one.
    Math.max(
      Math.min(...times),
      ...timesOf(before.filter((match) => !later.includes(match))).map(
        (time) => time + matchMinutes * 60_000,
      ),
    ),
    // Running late: not in the past.
    Math.ceil(+work.now / step) * step,
  );
  await planTimes(work, [...fresh, ...later], { start: new Date(start) });
}
