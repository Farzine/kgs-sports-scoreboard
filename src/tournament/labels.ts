import {
  bracketPart,
  type MatchData,
  type Source,
  type Structure,
} from "./types";

/** "Final", "Semi-final", "Round of 16" and so on. */
export function knockoutRoundName(round: number, rounds: number) {
  const left = rounds - round;
  if (left === 0) return "Final";
  if (left === 1) return "Semi-final";
  if (left === 2) return "Quarter-final";
  return `Round of ${2 ** (left + 1)}`;
}

/** "Upper semi-final", "Lower round 2" and so on. */
function doubleLabel(match: MatchData, knockoutRounds: number) {
  const { part, number } = bracketPart(match)!;
  // The final is round 2n, and its second match, if any, round 2n + 1.
  const rounds = Math.floor(knockoutRounds / 2);
  if (part === "final") return number === 1 ? "Final" : "Final, match 2";
  if (part === "upper")
    return `Upper ${knockoutRoundName(number, rounds).toLowerCase()}`;
  return match.round === rounds * 2 - 1
    ? "Lower final"
    : `Lower round ${number}`;
}

export function matchLabel(match: MatchData, knockoutRounds: number): string {
  switch (match.stage) {
    case "group":
      return match.group
        ? `Group ${match.group}, round ${match.round}`
        : `Round ${match.round}`;
    case "knockout":
      if (bracketPart(match)) return doubleLabel(match, knockoutRounds);
      return match.thirdPlace
        ? "Third-place match"
        : knockoutRoundName(match.round, knockoutRounds);
    case "swiss":
      return `Round ${match.round}`;
    case "round":
      return `Round ${match.round}`;
    case "extra":
      return "Extra match";
  }
}

/** "Group B, round 1", "Final" or "Round 2, heat 3" for a ranked round. */
export function roundLabel(
  match: MatchData,
  { cut, heatSize, runs }: Structure,
) {
  const round = `Round ${match.round}`;
  if (cut.mode !== "groups")
    return heatSize + runs > 1 ? `${round}, heat ${match.position}` : round;
  // Only the final is played without groups.
  const name = match.group
    ? `Group ${match.group}, ${round.toLowerCase()}`
    : "Final";
  return runs > 1 ? `${name}, run ${/\d+$/.exec(match.key)![0]}` : name;
}

/** Shown while nobody is known for a place yet. */
export function sourceLabel(
  source: Source,
  labelOf: (matchKey: string) => string,
): string {
  switch (source.type) {
    case "entry":
      return "Withdrawn";
    case "bye":
      return "Bye";
    case "group": {
      const place = ["Winner", "Runner-up"][source.place - 1];
      return place
        ? `${place} group ${source.group}`
        : `${source.place}. group ${source.group}`;
    }
    case "winner":
      return `Winner ${labelOf(source.matchKey)}`;
    case "loser":
      return `Loser ${labelOf(source.matchKey)}`;
  }
}

export const knockoutRounds = (matches: MatchData[]) =>
  Math.max(
    0,
    ...matches
      .filter((match) => match.stage === "knockout")
      .map((match) => match.round),
  );
