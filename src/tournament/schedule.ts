export interface Booked {
  /** Milliseconds, like every time here. */
  start: number;
  end: number;
  venue: string;
  people: string[];
}

export interface ToPlan {
  /** Matches of one block can run side by side. The next block waits. */
  block: string;
  /** Everyone who is known to play. */
  people: string[];
}

/**
 * Gives each match, in this order, the first free time and place: no place is
 * used twice and nobody plays twice at once, also not in another competition.
 */
export function planMatches(
  matches: ToPlan[],
  {
    start,
    minutes,
    venues,
    busy,
  }: { start: number; minutes: number; venues: string[]; busy: Booked[] },
): { start: number; venue: string }[] {
  const length = minutes * 60_000;
  const plan: { start: number; venue: string }[] = [];
  let open = start;
  let end = start;
  let taken: Booked[] = [];
  for (const [index, match] of matches.entries()) {
    if (index === 0 || match.block !== matches[index - 1]!.block) {
      open = end;
      taken = busy.filter((item) => item.end > open);
    }
    // Something can only become free when something else ends.
    const times = [open, ...taken.map((item) => item.end)].sort(
      (x, y) => x - y,
    );
    for (const time of times) {
      if (time < open) continue;
      const beside = taken.filter(
        (item) => item.start < time + length && item.end > time,
      );
      if (
        beside.some((item) =>
          item.people.some((id) => match.people.includes(id)),
        )
      )
        continue;
      const venue = venues.find(
        (name) =>
          !beside.some(
            (item) => item.venue.toLowerCase() === name.toLowerCase(),
          ),
      );
      if (venue === undefined) continue;
      plan.push({ start: time, venue });
      taken.push({
        start: time,
        end: time + length,
        venue,
        people: match.people,
      });
      end = Math.max(end, time + length);
      break;
    }
  }
  return plan;
}
