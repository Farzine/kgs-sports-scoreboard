import type { CompetitionView, MatchView } from "@/server/views";
import { knockoutRoundName } from "@/tournament/labels";
import { bracketPart, groupCut } from "@/tournament/types";

export interface Step {
  name: string;
  state: "done" | "now" | "next";
}

/** Longer competitions show one step that counts, e.g. "Round 4 of 9". */
const MOST_STEPS = 6;

export const isDouble = (matches: MatchView[]) => matches.some(bracketPart);

/** The way from the first match to the champion, one step per stage. */
export function steps(competition: CompetitionView): Step[] {
  const { format, matches, knockoutRounds, rounds, structure } = competition;
  const list: { name: string; matches: MatchView[] }[] = [];
  const add = (name: string, belongs: (match: MatchView) => boolean) =>
    list.push({ name, matches: matches.filter(belongs) });

  if (format === "groups_knockout")
    add("Groups", (match) => match.stage === "group");
  if (isDouble(matches))
    for (const [part, name] of Object.entries({
      upper: "Upper bracket",
      lower: matches.some((match) => match.number)
        ? "Losers bracket"
        : "Lower bracket",
      final: "Final",
    }))
      add(name, (match) => bracketPart(match)?.part === part);
  else if (format === "groups_knockout" || format === "knockout")
    for (let round = 1; round <= knockoutRounds; round++) {
      const name = knockoutRoundName(round, knockoutRounds);
      add(
        name.endsWith("-final") ? `${name}s` : name,
        (match) => match.stage === "knockout" && match.round === round,
      );
    }
  else {
    const last = Math.max(0, ...matches.map((match) => match.round));
    const count = format === "swiss" ? structure.swissRounds : last;
    for (let round = 1; round <= count; round++)
      add(
        rounds[round - 1]?.final ? "Final" : `Round ${round}`,
        (match) => match.round === round,
      );
    if (rounds.length && !rounds.at(-1)!.final) {
      // Without groups, nobody knows how many rounds it takes to the final.
      const planned = groupCut(competition)?.groups.length ?? 0;
      for (let round = last + 1; round <= planned; round++)
        add(`Round ${round}`, () => false);
      add("Final", () => false);
    }
  }

  const over = competition.status === "completed";
  const now = over
    ? -1
    : list.findIndex(
        ({ matches: mine }) =>
          !mine.length || mine.some((match) => match.status !== "completed"),
      );
  const result = list.map(({ name }, index): Step => ({
    name,
    state: now < 0 || index < now ? "done" : index === now ? "now" : "next",
  }));
  if (result.length <= MOST_STEPS) return result;
  if (format === "groups_knockout" || format === "knockout")
    return result.slice(Math.max(0, Math.min(now, result.length) - 2));
  return [
    now < 0
      ? { name: `${result.length} rounds`, state: "done" }
      : { name: `Round ${now + 1} of ${result.length}`, state: "now" },
  ];
}

/** Everyone who finished in this place, by name. */
export function placed(competition: CompetitionView, place: number) {
  const names = new Map(
    competition.entries.map((entry) => [entry.id, entry.name]),
  );
  return competition.placements
    .filter((row) => row.place === place)
    .map((row) => names.get(row.entryId)!);
}

export interface Leader {
  name: string;
  /** Points, time or score, as people say it. */
  value: string;
}

/** Who is in front, for formats with a table. A knockout has no leader. */
export function leader(competition: CompetitionView): Leader | null {
  const { entries, tables, rounds, format, matches } = competition;
  const name = (id: string) => entries.find((entry) => entry.id === id)!.name;
  const round = rounds.at(-1);
  if (round) {
    // Every group has its own leader.
    if (round.rows[0]?.group) return null;
    // Before the first result of a new round, nobody is in front.
    const [first] = matches
      .filter((match) => match.round === round.round)
      .flatMap((match) => match.field)
      .filter((slot) => slot.entered && slot.valid && slot.rank === 1);
    return first ? { name: first.name, value: first.primary } : null;
  }
  if (format !== "swiss" && format !== "round_robin") return null;
  const [first, second] = tables[0]?.rows ?? [];
  if (!first?.played || first.rank === second?.rank) return null;
  return {
    name: name(first.entryId),
    value: `${first.points} ${first.points === 1 ? "point" : "points"}`,
  };
}

/** Who can still win a knockout, or null while groups are played. */
export function stillIn(competition: CompetitionView): string[] | null {
  const open = competition.matches.filter(
    (match) => match.status !== "completed" && !match.thirdPlace,
  );
  if (!open.length || open.some((match) => match.stage !== "knockout"))
    return null;
  if (isDouble(competition.matches)) {
    const upper = competition.matches.filter(
      (match) => bracketPart(match)?.part === "upper",
    );
    const known = upper.flatMap((match) =>
      match.sides.filter((side) => side.known).map((side) => side.name),
    );
    // Only a loss in the lower bracket puts anyone out before the last match.
    const out = competition.matches
      .filter((match) => bracketPart(match)?.part === "lower" && match.winner)
      .map((match) => match.sides[match.winner === "a" ? 1 : 0]!.name);
    return [...new Set(known)].filter((name) => !out.includes(name));
  }
  const round = Math.min(...open.map((match) => match.round));
  return competition.matches
    .filter(
      (match) =>
        match.stage === "knockout" &&
        match.round === round &&
        !match.thirdPlace,
    )
    .flatMap(({ sides, winner }) =>
      // Whoever has lost in this round is out already.
      sides.filter(
        (side, index) =>
          side.known && (!winner || winner === (index ? "b" : "a")),
      ),
    )
    .map((side) => side.name);
}
