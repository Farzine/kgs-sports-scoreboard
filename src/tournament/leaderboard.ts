export interface PointsScheme {
  first: number;
  second: number;
  third: number;
  participation: number;
}

export interface LeaderboardInput {
  /** Only competitions whose results are confirmed as final. */
  competitions: {
    id: string;
    placements: { entryId: string; place: number }[];
    /** Who gets the points for each entry: people, or their departments. */
    members: Map<string, string[]>;
  }[];
  scheme: PointsScheme;
  /** People get the point for taking part once, departments for every entry. */
  mode: "people" | "departments";
}

export interface LeaderboardRow {
  id: string;
  rank: number;
  points: number;
  gold: number;
  silver: number;
  bronze: number;
  played: number;
  achievements: { competitionId: string; place: number; points: number }[];
}

export function computeLeaderboard({
  competitions,
  scheme,
  mode,
}: LeaderboardInput): LeaderboardRow[] {
  const rows = new Map<string, LeaderboardRow>();
  for (const { id: competitionId, placements, members } of competitions)
    for (const { entryId, place } of placements.toSorted(
      (x, y) => x.place - y.place,
    ))
      // One entry pays each person or department once, even a pair of colleagues.
      for (const id of new Set(members.get(entryId) ?? [])) {
        const row: LeaderboardRow = rows.get(id) ?? {
          id,
          rank: 0,
          points: 0,
          gold: 0,
          silver: 0,
          bronze: 0,
          played: 0,
          achievements: [],
        };
        const again = row.achievements.some(
          (item) => item.competitionId === competitionId,
        );
        if (mode === "people" && again && place > 3) continue;
        const points =
          place === 1
            ? scheme.first
            : place === 2
              ? scheme.second
              : place === 3
                ? scheme.third
                : scheme.participation;
        row.points += points;
        row.played++;
        if (place === 1) row.gold++;
        if (place === 2) row.silver++;
        if (place === 3) row.bronze++;
        row.achievements.push({ competitionId, place, points });
        rows.set(id, row);
      }

  const order = (x: LeaderboardRow, y: LeaderboardRow) =>
    y.points - x.points ||
    y.gold - x.gold ||
    y.silver - x.silver ||
    y.bronze - x.bronze;
  const sorted = [...rows.values()].sort(order);
  sorted.forEach((row, index) => {
    const previous = sorted[index - 1];
    row.rank =
      previous && order(previous, row) === 0 ? previous.rank : index + 1;
  });
  return sorted;
}
