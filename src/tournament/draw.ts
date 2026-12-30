import { fieldEngine } from "@/sports";
import { swissMatches } from "./swiss";
import {
  groupCut,
  newMatch,
  sameEntries,
  type CompetitionData,
  type EntryData,
  type GroupCut,
  type MatchData,
  type SideSlot,
  type Source,
} from "./types";

export const groupName = (index: number) => String.fromCharCode(65 + index);

/**
 * How many groups suit this many entries: at least three in each, one more
 * than go through, and a number that fills the knockout without byes.
 */
export function suggestedGroups(count: number, qualifiers: number) {
  const size = Math.max(3, qualifiers + 1);
  return [16, 8, 4, 2].find((groups) => count >= groups * size) ?? 1;
}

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

/**
 * The groups an organiser has arranged, in seed order. Entries without a group
 * join the smallest one. Without any arrangement the seeds are spread.
 */
export function arrangedGroups(entries: EntryData[], groupCount: number) {
  const sorted = entries.toSorted((x, y) => x.seed - y.seed);
  const groups = assignGroups([], groupCount);
  const placed = sorted.filter((entry) => groups.has(entry.group ?? ""));
  if (!placed.length)
    return assignGroups(
      sorted.map((entry) => entry.id),
      groupCount,
    );
  for (const entry of placed) groups.get(entry.group!)!.push(entry.id);
  for (const entry of sorted)
    if (!placed.includes(entry))
      [...groups.values()]
        .reduce((x, y) => (y.length < x.length ? y : x))
        .push(entry.id);
  return groups;
}

/** Everyone in seed order: the first of every group, then the second. */
export function groupOrder(groups: string[][]) {
  const longest = Math.max(0, ...groups.map((members) => members.length));
  return Array.from({ length: longest }, (_, place) =>
    groups.flatMap((members) => members[place] ?? []),
  ).flat();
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

/** The organiser's bracket for chess: six groups, two through, double elimination. */
const CHESS_SIX_GROUPS = [
  ...["1A", "bye", "2B", "2C", "1C", "bye", "1E", "2F"],
  ...["1B", "bye", "2A", "2D", "1D", "bye", "1F", "2E"],
].map((name): Source =>
  name === "bye"
    ? { type: "bye" }
    : { type: "group", group: name[1]!, place: Number(name[0]) },
);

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
  prefix = "KO-R",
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
              matchKey: `${prefix}${round - 1}-M${from}`,
            }));
      matches.push(
        newMatch({
          key: `${prefix}${round}-M${position}`,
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

/**
 * Double elimination. Losers of the upper bracket drop into the lower one, and
 * a second loss puts them out. Byes never reach the lower bracket: whoever
 * would meet one goes straight to the next match. The second match of the
 * final is added by reconcile() when it is needed.
 */
export function buildDoubleElimination(slots: Source[]): MatchData[] {
  const rounds = Math.log2(slots.length);
  const matches = buildKnockout(slots, false, "KO-U").map((match) => ({
    ...match,
    // Lower rounds are played in between.
    round: match.round === 1 ? 1 : match.round * 2 - 2,
  }));
  const losers = (round: number) =>
    Array.from({ length: slots.length / 2 ** round }, (_, i): Source => {
      const bye =
        round === 1 && [slots[i * 2]!, slots[i * 2 + 1]!].some(isByeSource);
      return bye
        ? { type: "bye" }
        : { type: "loser", matchKey: `KO-U${round}-M${i + 1}` };
    });

  let alive = losers(1);
  let number = 0;
  for (let step = 1; step <= rounds * 2 - 2; step++) {
    let pairs: [Source, Source][];
    if (step % 2) {
      pairs = Array.from({ length: alive.length / 2 }, (_, i) => [
        alive[i * 2]!,
        alive[i * 2 + 1]!,
      ]);
    } else {
      const dropped = losers(step / 2 + 1);
      // Turning every other round around keeps recent opponents apart.
      if (step % 4) dropped.reverse();
      pairs = alive.map((source, i) => [dropped[i]!, source]);
    }
    if (pairs.some((pair) => !pair.some(isByeSource))) number++;
    let position = 0;
    alive = pairs.map(([a, b]) => {
      if (isByeSource(a)) return b;
      if (isByeSource(b)) return a;
      const key = `KO-L${number}-M${++position}`;
      matches.push(
        newMatch({
          key,
          stage: "knockout",
          round: step + 1,
          position,
          sides: [slot(a), slot(b)],
        }),
      );
      return { type: "winner", matchKey: key };
    });
  }
  matches.push(
    newMatch({
      key: "KO-F1",
      stage: "knockout",
      round: rounds * 2,
      position: 1,
      sides: [
        slot({ type: "winner", matchKey: `KO-U${rounds}-M1` }),
        slot(alive[0]!),
      ],
    }),
  );
  return matches;
}

/** The knockout that the settings ask for. */
export const buildBracket = (
  { elimination, thirdPlace }: CompetitionData["structure"],
  slots: Source[],
) =>
  elimination === "double"
    ? buildDoubleElimination(slots)
    : buildKnockout(slots, thirdPlace);

const isByeSource = (source: Source) => source.type === "bye";

/** One match for each heat and run. Heats of a group carry its letter. */
function fieldMatches(
  competition: CompetitionData,
  heats: string[][],
  round: number,
  grouped: boolean,
): MatchData[] {
  const engine = fieldEngine(competition.sport);
  return Array.from({ length: competition.structure.runs }, (_, run) =>
    heats.map((entryIds, heat) =>
      newMatch({
        key: `RD-R${round}-H${heat + 1}-T${run + 1}`,
        stage: "round",
        round,
        group: grouped ? groupName(heat) : null,
        position: run * heats.length + heat + 1,
        field: entryIds.map((entryId) => ({
          entryId,
          data: engine.empty(competition.rules),
          version: 0,
        })),
      }),
    ),
  ).flat();
}

/** Heats for one ranked round. Every run repeats all heats. */
export function buildHeats(
  competition: CompetitionData,
  entryIds: string[],
  round: number,
) {
  const { heatSize } = competition.structure;
  const count = heatSize ? Math.ceil(entryIds.length / heatSize) : 1;
  const heats = Array.from({ length: count }, (_, heat) =>
    entryIds.filter((_, index) => index % count === heat),
  );
  return fieldMatches(competition, heats, round, false);
}

/** The groups of one round. A single group is the final and has no letter. */
export const buildGroupHeats = (
  competition: CompetitionData,
  groups: string[][],
  round: number,
) => fieldMatches(competition, groups, round, groups.length > 1);

/**
 * Spreads everyone who got through over the groups of the next round: winners
 * first, evenly, and away from those they have just met. There are fewer groups
 * than planned when so many dropped out that these would put nobody out.
 */
export function nextGroups(
  { groups, through }: Pick<GroupCut, "groups" | "through">,
  round: number,
  qualified: { entryId: string; group: string | null; rank: number }[],
) {
  const { length } = qualified;
  const planned = groups[round - 1] ?? 1;
  const count =
    length >= planned * 2 && length > planned * through
      ? planned
      : Math.max(1, Math.min(planned, Math.floor(length / (through + 1))));
  const next = Array.from({ length: count }, (): typeof qualified => []);
  for (const row of qualified.toSorted((x, y) => x.rank - y.rank)) {
    const met = (members: typeof qualified) =>
      members.filter(({ group }) => group === row.group).length;
    next
      .reduce((x, y) =>
        y.length < x.length || (y.length === x.length && met(y) < met(x))
          ? y
          : x,
      )
      .push(row);
  }
  return next.map((members) => members.map(({ entryId }) => entryId));
}

/** Two entries who meet. One of them can be missing, which is a bye. */
export type Pair = [string | null, string | null];

/** How many matches the first round has when somebody draws it by hand. */
export const openingMatches = (format: "knockout" | "swiss", count: number) =>
  format === "knockout" ? nextPowerOfTwo(count) / 2 : Math.ceil(count / 2);

/** Puts these entries in the free places, first where nobody is yet. */
export function fillPairs(pairs: Pair[], ids: string[]): Pair[] {
  const rest = [...ids];
  return pairs
    .map(([a, b]): Pair => [a ?? (b ? null : (rest.shift() ?? null)), b])
    .map(([a, b]): Pair => [
      a ?? rest.shift() ?? null,
      b ?? rest.shift() ?? null,
    ]);
}

/** Why these pairs are no first round for these entries, or null. */
export function pairsProblem(
  format: CompetitionData["format"],
  entryIds: string[],
  pairs: Pair[],
) {
  if (format !== "knockout" && format !== "swiss")
    return "In this format nobody is paired by hand.";
  const placed = pairs.flat().filter((id) => id !== null);
  if (
    pairs.length !== openingMatches(format, entryIds.length) ||
    !sameEntries(entryIds.toSorted(), placed.toSorted()) ||
    new Set(placed).size !== placed.length
  )
    return "Everyone needs exactly one place in the first round.";
  if (pairs.some(([a, b]) => !a && !b))
    return "Every match of the first round needs at least one player.";
  return null;
}

/** Every match that can be known before play starts. */
export function drawCompetition(
  competition: CompetitionData,
  entries: EntryData[],
  /** The first round of a knockout or a Swiss, when it is drawn by hand. */
  pairs?: Pair[],
): { matches: MatchData[]; groups: Map<string, string[]> } {
  const { sport, structure, format } = competition;
  const ids = entries
    .toSorted((x, y) => x.seed - y.seed)
    .map((entry) => entry.id);
  const none = new Map<string, string[]>();
  const knockout = (slots: Source[]) => buildBracket(structure, slots);

  switch (format) {
    case "knockout":
      return {
        matches: knockout(
          pairs
            ? pairs
                .flat()
                .map((entryId) =>
                  entryId ? { type: "entry", entryId } : { type: "bye" },
                )
            : seedSlots(ids.map((entryId) => ({ type: "entry", entryId }))),
        ),
        groups: none,
      };
    case "round_robin":
    case "groups_knockout": {
      const groups =
        format === "round_robin"
          ? assignGroups(ids, 1)
          : arrangedGroups(entries, structure.groupCount);
      const matches = groupMatches(groups, structure.doubleRound);
      if (format === "groups_knockout")
        matches.push(
          ...knockout(
            sport === "chess" &&
              structure.elimination === "double" &&
              structure.groupCount === 6 &&
              structure.qualifiersPerGroup === 2
              ? CHESS_SIX_GROUPS
              : groupSlots(structure.groupCount, structure.qualifiersPerGroup),
          ),
        );
      return { matches, groups };
    }
    case "rounds": {
      const cut = groupCut(competition);
      if (cut) {
        const groups = arrangedGroups(entries, cut.groups[0]!);
        return {
          matches: buildGroupHeats(competition, [...groups.values()], 1),
          groups,
        };
      }
      return { matches: buildHeats(competition, ids, 1), groups: none };
    }
    case "swiss":
      // Otherwise reconcile() pairs the first round, like every later one.
      return {
        matches: pairs
          ? swissMatches(
              1,
              pairs.filter((pair): pair is [string, string] =>
                pair.every(Boolean),
              ),
              pairs.find((pair) => !pair.every(Boolean))?.find(Boolean) ??
                undefined,
            )
          : [],
        groups: none,
      };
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

/** Why a draw cannot be made with these entries, or null. */
export function drawProblem(
  { format, structure }: Pick<CompetitionData, "format" | "structure">,
  entries: EntryData[],
): string | null {
  const count = entries.length;
  if (count < 2) return "Add at least two entries before making the draw.";
  const cut = groupCut({ format, structure });
  if (cut) {
    const [groupCount, places] = [cut.groups[0]!, cut.groups[0]! * cut.size];
    if (count > places)
      return `${count} players are too many for ${groupCount} groups of ${cut.size}. Remove some, or change the groups in the settings.`;
    for (const [group, { length }] of arrangedGroups(entries, groupCount)) {
      if (length < 2) return `Group ${group} needs at least two players.`;
      if (length > cut.size)
        return `Group ${group} has ${length} players. At most ${cut.size} can play in it.`;
    }
  }
  if (format === "groups_knockout") {
    if (count < structure.groupCount * 2)
      return `${count} entries are not enough for ${structure.groupCount} groups. Each group needs at least two.`;
    const [group, { length: smallest }] = [
      ...arrangedGroups(entries, structure.groupCount),
    ].reduce((x, y) => (y[1].length < x[1].length ? y : x));
    if (smallest < 2) return `Group ${group} needs at least two entries.`;
    if (smallest < structure.qualifiersPerGroup)
      return `Group ${group} has ${smallest} entries, but ${structure.qualifiersPerGroup} go through from each group.`;
    if (structure.groupCount * structure.qualifiersPerGroup < 2)
      return "At least two entries must reach the knockout.";
  }
  const inKnockout =
    format === "knockout"
      ? count
      : structure.groupCount * structure.qualifiersPerGroup;
  if (
    (format === "knockout" || format === "groups_knockout") &&
    structure.elimination === "double" &&
    inKnockout < 3
  )
    return "Double elimination needs at least three entries in the knockout.";
  // Up to half as many rounds as players, new opponents can always be found.
  const safeRounds = Math.max(Math.floor(count / 2), 1);
  if (format === "swiss" && structure.swissRounds > safeRounds)
    return `With ${count} entries, more than ${safeRounds} Swiss ${safeRounds === 1 ? "round" : "rounds"} can force a repeated pairing. Use fewer rounds or a round robin.`;
  return null;
}
