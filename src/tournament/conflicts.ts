export interface Booking {
  id: string;
  label: string;
  start: Date;
  minutes: number;
  venue: string;
  people: { id: string; name: string }[];
}

export interface Conflict {
  matchIds: [string, string];
  message: string;
}

/** Finds people and places that are booked twice at the same time. */
export function findConflicts(bookings: Booking[]): Conflict[] {
  const sorted = bookings.toSorted((x, y) => +x.start - +y.start);
  const conflicts: Conflict[] = [];
  for (const [index, first] of sorted.entries()) {
    const end = +first.start + first.minutes * 60_000;
    for (const second of sorted.slice(index + 1)) {
      if (+second.start >= end) break;
      const ids = new Set(first.people.map((person) => person.id));
      const both = second.people.filter((person) => ids.has(person.id));
      const reasons = both.map((person) => `${person.name} plays in both`);
      if (
        first.venue &&
        first.venue.toLowerCase() === second.venue.toLowerCase()
      )
        reasons.push(`both use ${first.venue}`);
      if (reasons.length)
        conflicts.push({
          matchIds: [first.id, second.id],
          message: `${first.label} and ${second.label} overlap: ${reasons.join(", ")}.`,
        });
    }
  }
  return conflicts;
}
