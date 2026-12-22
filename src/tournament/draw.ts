import { fieldEngine } from "@/sports";
import {
  newMatch,
  type CompetitionData,
  type EntryData,
  type MatchData,
  type SideSlot,
  type Source,
} from "./types";

export const groupName = (index: number) => String.fromCharCode(65 + index);

/** Spreads seeds over groups: A B C D, then D C B A, and so on. */
export function assignGroups(entryIds: string[], groupCount: number) {
  const groups = new Map<string, string[]>();
  for (let i = 0; i < groupCount; i++) groups.set(groupName(i), []);
  for (const [index, id] of entryIds.entries()) {
    const row = Math.floor(index / groupCount);
    const column = index % groupCount;
    const group = row % 2 === 0 ? column : groupCount - 1 - column;
    groups.get(groupName(group))!.push(id);
  }
  return groups;
}

/** Everyone meets everyone. Each round lists the pairs that can run at once. */
export function roundRobin(
  ids: string[],
  double = false,
): [string, string][][] {
  const ring: (string | null)[] = ids.length % 2 ? [...ids, null] : [...ids];
  const rounds: [string, string][][] = [];
  for (let round = 0; round < ring.length - 1; round++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < ring.length / 2; i++) {
      const home = ring[i];
      const away = ring[ring.length - 1 - i];
      // Swap the first pair every other round so nobody is always side A.
      if (home && away)
        pairs.push(i === 0 && round % 2 ? [away, home] : [home, away]);
    }
    rounds.push(pairs);
    ring.splice(1, 0, ring.pop()!);
  }
  return double
    ? [
        ...rounds,
        ...rounds.map((pairs) =>
          pairs.map(([a, b]): [string, string] => [b, a]),
        ),
      ]
    : rounds;
}

/** Seed numbers in bracket order: 1 8 4 5 2 7 3 6 for eight places. */
function seedOrder(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const sum = order.length * 2 + 1;
    order = order.flatMap((seed) => [seed, sum - seed]);
  }
  return order;
}

const nextPowerOfTwo = (value: number) =>
  2 ** Math.ceil(Math.log2(Math.max(value, 2)));

/** Puts seeds in bracket order. The best seeds get the byes. */
export function seedSlots(seeds: Source[]): Source[] {
  return seedOrder(nextPowerOfTwo(seeds.length)).map(
    (seed) => seeds[seed - 1] ?? { type: "bye" },
  );
}

/** First-round order for group qualifiers. Keeps group mates apart. */
export function groupSlots(groupCount: number, qualifiers: number): Source[] {
  const place = (group: number, rank: number): Source => ({
    type: "group",
    group: groupName(group),
    place: rank,
  });

  if (
    qualifiers === 2 &&
    groupCount >= 2 &&
    Number.isInteger(Math.log2(groupCount))
  ) {
    // 1A v 2B and 1C v 2D on the left, 1B v 2A and 1D v 2C on the right.
    const left: Source[] = [];
    const right: Source[] = [];
    for (let g = 0; g < groupCount; g += 2) {
      left.push(place(g, 1), place(g + 1, 2));
      right.push(place(g + 1, 1), place(g, 2));
    }
    return [...left, ...right];
  }

  const seeds: Source[] = [];
  for (let rank = 1; rank <= qualifiers; rank++)
    for (let g = 0; g < groupCount; g++) seeds.push(place(g, rank));
  return separate(seedSlots(seeds));
}

/**
 * Swaps qualifiers of the same rank until group mates meet as late as possible.
 * Byes and the order of the seeds stay as they are.
 */
function separate(slots: Source[]) {
  const rounds = Math.log2(slots.length);
  const cost = () => {
    const mates = Map.groupBy(
      slots.flatMap((slot, at) =>
        slot.type === "group" ? [{ group: slot.group, at }] : [],
      ),
      ({ group }) => group,
    );
    let total = 0;
    for (const list of mates.values())
      for (const [index, x] of list.entries())
        for (const y of list.slice(index + 1)) {
          // The round in which two places of the bracket meet.
          const round = 32 - Math.clz32(x.at ^ y.at);
          // Before the final, one round earlier is far worse.
          if (round < rounds) total += 100 ** (rounds - round);
        }
    return total;
  };
  const swap = (i: number, j: number) =>
    ([slots[i], slots[j]] = [slots[j]!, slots[i]!]);

  for (let current = cost(); current > 0;) {
    let best = { cost: current, i: 0, j: 0 };
    for (const [i, x] of slots.entries())
      for (const [j, y] of slots.entries())
        if (i < j && x.type === "group" && y.type === "group")
          if (x.place === y.place) {
            swap(i, j);
            const next = cost();
            swap(i, j);
            if (next < best.cost) best = { cost: next, i, j };
          }
    if (best.cost === current) break;
    swap(best.i, best.j);
    current = best.cost;
  }
  return slots;
}

const slot = (source: Source): SideSlot => ({
  source,
  entryId: source.type === "entry" ? source.entryId : null,
});

/** Builds every knockout match from the first round to the final. */
export function buildKnockout(
  slots: Source[],
  thirdPlace: boolean,
): MatchData[] {
  const rounds = Math.log2(slots.length);
  const matches: MatchData[] = [];
  for (let round = 1; round <= rounds; round++) {
    const count = slots.length / 2 ** round;
    for (let position = 1; position <= count; position++) {
      const sides =
        round === 1
          ? [slots[position * 2 - 2]!, slots[position * 2 - 1]!]
          : [position * 2 - 1, position * 2].map((from): Source => ({
              type: "winner",
              matchKey: `KO-R${round - 1}-M${from}`,
            }));
      matches.push(
        newMatch({
          key: `KO-R${round}-M${position}`,
          stage: "knockout",
          round,
          position,
          sides: sides.map(slot),
        }),
      );
    }
  }
  if (thirdPlace && rounds >= 2)
    matches.push(
      newMatch({
        key: "KO-3RD",
        stage: "knockout",
        round: rounds,
        position: 2,
        thirdPlace: true,
        sides: [1, 2].map((from) =>
          slot({ type: "loser", matchKey: `KO-R${rounds - 1}-M${from}` }),
        ),
      }),
    );
  return matches;
}

/** Heats for one ranked round. Every run repeats all heats. */
export function buildHeats(
  competition: CompetitionData,
  entryIds: string[],
  round: number,
): MatchData[] {
  const { heatSize, runs } = competition.structure;
  const engine = fieldEngine(competition.sport);
  const heats = heatSize ? Math.ceil(entryIds.length / heatSize) : 1;
  const matches: MatchData[] = [];
  for (let run = 1; run <= runs; run++)
    for (let heat = 1; heat <= heats; heat++)
      matches.push(
        newMatch({
          key: `RD-R${round}-H${heat}-T${run}`,
          stage: "round",
          round,
          position: (run - 1) * heats + heat,
          field: entryIds
            .filter((_, index) => index % heats === heat - 1)
            .map((entryId) => ({
              entryId,
              data: engine.empty(competition.rules),
              version: 0,
            })),
        }),
      );
  return matches;
}

/** Every match that can be known before play starts. */
export function drawCompetition(
  competition: CompetitionData,
  entries: EntryData[],
): { matches: MatchData[]; groups: Map<string, string[]> } {
  const { structure, format } = competition;
  const ids = entries
    .toSorted((x, y) => x.seed - y.seed)
    .map((entry) => entry.id);
  const none = new Map<string, string[]>();

  switch (format) {
    case "knockout":
      return {
        matches: buildKnockout(
          seedSlots(ids.map((entryId) => ({ type: "entry", entryId }))),
          structure.thirdPlace,
        ),
        groups: none,
      };
    case "round_robin":
    case "groups_knockout": {
      const groups = assignGroups(
        ids,
        format === "round_robin" ? 1 : structure.groupCount,
      );
      const matches = groupMatches(groups, structure.doubleRound);
      if (format === "groups_knockout")
        matches.push(
          ...buildKnockout(
            groupSlots(structure.groupCount, structure.qualifiersPerGroup),
            structure.thirdPlace,
          ),
        );
      return { matches, groups };
    }
    case "rounds":
      return { matches: buildHeats(competition, ids, 1), groups: none };
    case "swiss":
      // The first round is paired by reconcile(), like every later round.
      return { matches: [], groups: none };
  }
}

export function groupMatches(
  groups: Map<string, string[]>,
  doubleRound: boolean,
): MatchData[] {
  return [...groups].flatMap(([group, members]) =>
    roundRobin(members, doubleRound).flatMap((pairs, index) =>
      pairs.map(([a, b], position) =>
        newMatch({
          key: `G${group}-R${index + 1}-M${position + 1}`,
          stage: "group",
          group,
          round: index + 1,
          position: position + 1,
          sides: [a, b].map((entryId) => slot({ type: "entry", entryId })),
        }),
      ),
    ),
  );
}

/** Why a draw cannot be made with this many entries, or null. */
export function drawProblem(
  { format, structure }: Pick<CompetitionData, "format" | "structure">,
  count: number,
): string | null {
  if (count < 2) return "Add at least two entries before making the draw.";
  if (format === "groups_knockout") {
    const smallest = Math.floor(count / structure.groupCount);
    if (smallest < 2)
      return `${count} entries are not enough for ${structure.groupCount} groups. Each group needs at least two.`;
    if (smallest < structure.qualifiersPerGroup)
      return `The smallest group has ${smallest} entries, but ${structure.qualifiersPerGroup} go through from each group.`;
    if (structure.groupCount * structure.qualifiersPerGroup < 2)
      return "At least two entries must reach the knockout.";
  }
  // Up to half as many rounds as players, new opponents can always be found.
  const safeRounds = Math.max(Math.floor(count / 2), 1);
  if (format === "swiss" && structure.swissRounds > safeRounds)
    return `With ${count} entries, more than ${safeRounds} Swiss ${safeRounds === 1 ? "round" : "rounds"} can force a repeated pairing. Use fewer rounds or a round robin.`;
  return null;
}
