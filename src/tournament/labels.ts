import type { MatchData, Source } from "./types";

/** "Final", "Semi-final", "Round of 16" and so on. */
export function knockoutRoundName(round: number, rounds: number) {
  const left = rounds - round;
  if (left === 0) return "Final";
  if (left === 1) return "Semi-final";
  if (left === 2) return "Quarter-final";
  return `Round of ${2 ** (left + 1)}`;
}

export function matchLabel(match: MatchData, knockoutRounds: number): string {
  switch (match.stage) {
    case "group":
      return match.group
        ? `Group ${match.group}, round ${match.round}`
        : `Round ${match.round}`;
    case "knockout":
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
