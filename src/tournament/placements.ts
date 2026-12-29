import { computeRound } from "./field";
import { computeStandings, openTies } from "./standings";
import {
  loserOf,
  winnerOf,
  type CompetitionData,
  type EntryData,
  type MatchData,
} from "./types";

export interface Placement {
  entryId: string;
  /** Shared when the format does not separate them. */
  place: number;
}

export interface FinalOrder {
  /** True when every match is finished and the top three are settled. */
  complete: boolean;
  placements: Placement[];
}

const incomplete: FinalOrder = { complete: false, placements: [] };

/** The final order of a competition, once it has one. */
export function computePlacements(
  competition: CompetitionData,
  entries: EntryData[],
  matches: MatchData[],
): FinalOrder {
  const counted = matches.filter((match) => match.stage !== "extra");
  if (!counted.length || counted.some((match) => match.status !== "completed"))
    return incomplete;

  switch (competition.format) {
    case "round_robin":
    case "swiss": {
      const rows = computeStandings(
        competition,
        entries.map((entry) => entry.id),
        counted,
        competition.format === "swiss" ? "swiss" : "group:A",
      );
      const played = Math.max(...counted.map((match) => match.round));
      if (
        openTies(rows, 3).length ||
        (competition.format === "swiss" &&
          played < competition.structure.swissRounds)
      )
        return incomplete;
      return {
        complete: true,
        placements: rows.map(({ entryId, rank }) => ({ entryId, place: rank })),
      };
    }

    case "rounds": {
      const last = Math.max(...counted.map((match) => match.round));
      const placements: Placement[] = [];
      const placed = new Set<string>();
      // Nobody has won a round in which nobody has a result.
      if (!computeRound(competition, last, counted).rows.some((r) => r.valid))
        return incomplete;
      for (let round = last; round >= 1; round--) {
        const table = computeRound(competition, round, counted);
        if (table.openTies.length) return incomplete;
        const offset = placed.size;
        const rest = table.rows.filter((row) => !placed.has(row.entryId));
        for (const row of rest) {
          placed.add(row.entryId);
          if (row.absent && round === 1) continue;
          placements.push({
            entryId: row.entryId,
            // Behind everyone who got further and did better in this round.
            place:
              offset + 1 + rest.filter((other) => other.rank < row.rank).length,
          });
        }
      }
      return {
        complete: true,
        placements: placements.sort((x, y) => x.place - y.place),
      };
    }

    case "knockout":
    case "groups_knockout":
      return knockoutPlacements(entries, counted);
  }
}

function knockoutPlacements(
  entries: EntryData[],
  matches: MatchData[],
): FinalOrder {
  const knockout = matches.filter((match) => match.stage === "knockout");
  const rounds = Math.max(...knockout.map((match) => match.round));
  const placements: Placement[] = [];
  const place = (entryId: string | null, value: number) => {
    if (entryId && !placements.some((row) => row.entryId === entryId))
      placements.push({ entryId, place: value });
  };

  const final = knockout.find((m) => m.round === rounds && !m.thirdPlace);
  if (!final || !winnerOf(final)) return incomplete;
  place(winnerOf(final), 1);
  place(loserOf(final), 2);

  const third = knockout.find((match) => match.thirdPlace);
  if (third) {
    place(winnerOf(third), 3);
    place(loserOf(third), 4);
  }
  for (let round = rounds - 1; round >= 1; round--) {
    const value = placements.length + 1;
    knockout
      .filter((match) => match.round === round)
      .forEach((match) => place(loserOf(match), value));
  }
  const rest = placements.length + 1;
  entries.forEach((entry) => place(entry.id, rest));
  return { complete: true, placements };
}
