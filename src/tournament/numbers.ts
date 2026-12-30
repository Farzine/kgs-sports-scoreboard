import type { Sport } from "@/sports";
import { bracketPart, isByeMatch, type MatchData } from "./types";

/**
 * Match numbers for a double elimination in chess, in the order of play: the
 * organiser's bracket names its places "Loser of 8". Byes have no number.
 * Empty for every other knockout.
 */
export function matchNumbers(
  sport: Sport,
  matches: Pick<MatchData, "key" | "round" | "position" | "sides">[],
): Map<string, number> {
  if (sport !== "chess") return new Map();
  const bracket = matches.flatMap((match) => {
    const place = bracketPart(match);
    return place && !isByeMatch(match) ? [{ ...match, ...place }] : [];
  });
  const upperFinal = Math.max(
    0,
    ...bracket.map(({ part, number }) => (part === "upper" ? number : 0)),
  );
  // Matches of the same round: the upper final, the lower bracket, the upper.
  const turn = ({ part, number }: (typeof bracket)[number]) =>
    part === "lower" ? 1 : part === "upper" && number < upperFinal ? 2 : 0;
  // Where the losers come in from the other end, the numbers do too.
  const place = ({ part, round, position }: (typeof bracket)[number]) =>
    part === "lower" && [0, 3].includes(round % 4) ? -position : position;
  return new Map(
    bracket
      .sort(
        (x, y) => x.round - y.round || turn(x) - turn(y) || place(x) - place(y),
      )
      .map(({ key }, index) => [key, index + 1]),
  );
}
