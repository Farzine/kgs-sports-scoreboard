import { fieldEngine } from "@/sports";
import {
  arrangedGroups,
  buildBracket,
  buildHeats,
  groupMatches,
  type Pair,
} from "./draw";
import {
  hasProgress,
  isByeMatch,
  newMatch,
  type CompetitionData,
  type EntryData,
  type MatchData,
  type Source,
} from "./types";

/**
 * Changes to a competition whose draw is made. Everyone who is not concerned
 * keeps their group, their opponents and their scores. A string is the reason
 * why a change is not possible.
 */

/**
 * One group more. It is empty, or gets the last players of the biggest groups
 * when it needs some to be playable. Nobody else moves.
 */
export function addGroup(groups: string[][], least = 0): string[][] {
  const next = groups.map((members) => [...members]);
  const added: string[] = [];
  while (added.length < least)
    added.unshift(next.reduce((x, y) => (y.length >= x.length ? y : x)).pop()!);
  return [...next, added];
}

/** One group less. Its players go to the smallest of the others. */
export function dropGroup(groups: string[][], index: number): string[][] {
  const next = groups.filter((_, i) => i !== index).map((ids) => [...ids]);
  for (const id of groups[index]!)
    next.reduce((x, y) => (y.length < x.length ? y : x)).push(id);
  return next;
}

const has = (match: MatchData, id: string) =>
  [...match.sides, ...match.field].some((slot) => slot.entryId === id);
const started = (matches: MatchData[]) => matches.some(hasProgress);
const inStage = (matches: MatchData[], stage: MatchData["stage"]) =>
  matches.filter((match) => match.stage === stage);

/** The matches after this entry came in. `entries` has it already. */
export function joinMatches(
  competition: CompetitionData,
  entries: EntryData[],
  matches: MatchData[],
  id: string,
): MatchData[] | string {
  switch (competition.format) {
    case "round_robin":
    case "groups_knockout":
      return regroup(competition, entries, matches);
    case "knockout":
      return joinBracket(competition, entries, matches, id);
    case "swiss":
      return joinSwiss(competition, matches, id);
    case "rounds":
      return joinRound(competition, entries, matches, id);
  }
}

/** The matches after this entry left. `entries` no longer has it. */
export function leaveMatches(
  competition: CompetitionData,
  entries: EntryData[],
  before: MatchData[],
  id: string,
): MatchData[] | string {
  const matches = before
    .filter((match) => match.stage !== "extra" || !has(match, id))
    .map((match) => ({
      ...match,
      // In the first round of a knockout, `firstRound()` still needs it.
      sides: match.sides.map(({ fixed, ...side }) =>
        fixed && (fixed !== id || side.source.type === "entry")
          ? { ...side, fixed }
          : side,
      ),
    }));
  switch (competition.format) {
    case "round_robin":
    case "groups_knockout":
      return regroup(competition, entries, matches);
    case "knockout":
      return leaveBracket(competition, matches, id);
    case "swiss":
      return leaveSwiss(matches, id);
    case "rounds":
      return matches
        .map((match) => ({
          ...match,
          field: match.field.filter((slot) => slot.entryId !== id),
        }))
        .filter((match) => match.stage !== "round" || match.field.length);
  }
}

/** Group matches for the groups as they are now. Played ones stay. */
function regroup(
  competition: CompetitionData,
  entries: EntryData[],
  matches: MatchData[],
) {
  const { format, structure } = competition;
  const wanted = groupMatches(
    arrangedGroups(
      entries,
      format === "round_robin" ? 1 : structure.groupCount,
    ),
    structure.doubleRound,
  );
  const others = matches.filter((match) => match.stage !== "group");
  if (!started(matches)) return [...wanted, ...others];

  const old = inStage(matches, "group");
  const pairOf = ({ group, sides }: MatchData) =>
    [group, ...sides.map((side) => side.entryId).toSorted()].join();
  const rest = [...old];
  const kept: MatchData[] = [];
  const missing = wanted.filter((match) => {
    const index = rest.findIndex((row) => pairOf(row) === pairOf(match));
    if (index !== -1) kept.push(...rest.splice(index, 1));
    return index === -1;
  });
  // A newcomer plays in each of these, so they come one after the other.
  const rounds = new Map<string | null, number>();
  for (const { group, round } of old)
    rounds.set(group, Math.max(round, rounds.get(group) ?? 0));
  const added = missing.map((match) => {
    const round = (rounds.get(match.group) ?? 0) + 1;
    rounds.set(match.group, round);
    return {
      ...match,
      round,
      position: 1,
      key: `G${match.group}-R${round}-M1`,
    };
  });
  return [...kept, ...added, ...others];
}

const PLAYED =
  "This entry has already played. Give a walkover in the next match instead.";

/** Who stands where in the first round of a knockout. Null is a bye. */
const firstRound = (matches: MatchData[]) =>
  matches
    .filter((match) => /^KO-[RU]1-/.test(match.key))
    .sort((x, y) => x.position - y.position)
    .map((match) =>
      match.sides.map((side) =>
        side.source.type === "entry"
          ? (side.fixed ?? side.source.entryId)
          : null,
      ),
    ) as Pair[];

/** The bracket for this first round, with the results that still belong. */
function rebuild(
  { structure }: CompetitionData,
  matches: MatchData[],
  pairs: Pair[],
) {
  const old = new Map(matches.map((match) => [match.key, match]));
  const fresh = buildBracket(
    structure,
    pairs
      .flat()
      .map((entryId): Source =>
        entryId ? { type: "entry", entryId } : { type: "bye" },
      ),
  );
  const cameFrom = ({ sides }: MatchData) =>
    JSON.stringify(
      sides.map(({ source, fixed }) =>
        source.type === "entry" ? (fixed ?? source.entryId) : source,
      ),
    );
  const second = old.get("KO-F2");
  return [
    ...fresh.map((match) => {
      const row = old.get(match.key);
      if (!row || cameFrom(row) !== cameFrom(match)) return match;
      return match.sides.some((side) => side.source.type === "entry")
        ? { ...row, sides: match.sides }
        : row;
    }),
    ...(second ? [second] : []),
    ...inStage(matches, "extra"),
  ];
}

function joinBracket(
  competition: CompetitionData,
  entries: EntryData[],
  matches: MatchData[],
  id: string,
) {
  let pairs = firstRound(matches);
  if (!pairs.some((pair) => pair.includes(null))) {
    if (started(matches))
      return "Every place in the bracket is taken, and it cannot grow once a match has started.";
    // Twice as big: everyone gets a bye and then meets the same opponent.
    pairs = pairs.flat().map((entryId): Pair => [entryId, null]);
  }
  // Against the weakest who has a bye, best of all one who has not played on.
  const seeds = new Map(entries.map((entry) => [entry.id, entry.seed]));
  const waiting = pairs
    .filter((pair) => pair.includes(null))
    .map((pair) => {
      const other = (pair[0] ?? pair[1])!;
      return {
        pair,
        played: matches.some(
          (match) => hasProgress(match) && has(match, other),
        ),
        seed: seeds.get(other) ?? 0,
      };
    })
    .sort((x, y) => Number(x.played) - Number(y.played) || y.seed - x.seed);
  const { pair } = waiting[0]!;
  pair[pair[0] ? 1 : 0] = id;
  return rebuild(competition, matches, pairs);
}

function leaveBracket(
  competition: CompetitionData,
  matches: MatchData[],
  id: string,
) {
  if (matches.some((match) => hasProgress(match) && has(match, id)))
    return PLAYED;
  let pairs = firstRound(matches);
  const mine = pairs.find((pair) => pair.includes(id));
  if (!mine) return matches;
  mine[mine[0] === id ? 0 : 1] = null;
  if (!mine[0] && !mine[1]) {
    if (started(matches))
      return "This entry has a bye in the first round. Give a walkover in the next match instead.";
    // Somebody from a full match takes the bye.
    const full = pairs.findLast(([a, b]) => a && b);
    if (full) [mine[0], full[1]] = [full[1], null];
  }
  if (
    !started(matches) &&
    pairs.length > 1 &&
    pairs.every((p) => !p[0] || !p[1])
  ) {
    // Nobody would play in the first round, so it is left out.
    const through = pairs.map(([a, b]) => a ?? b);
    pairs = Array.from({ length: through.length / 2 }, (_, i): Pair => [
      through[i * 2]!,
      through[i * 2 + 1]!,
    ]);
  }
  return rebuild(competition, matches, pairs);
}

const lastRound = (matches: MatchData[]) =>
  Math.max(...inStage(matches, "swiss").map((match) => match.round));

/** Without an opponent this is a bye. */
const swissMatch = (
  match: Pick<MatchData, "key" | "round" | "position">,
  a: string,
  b?: string,
) =>
  newMatch({
    key: match.key,
    round: match.round,
    position: match.position,
    stage: "swiss",
    sides: [
      { source: { type: "entry", entryId: a }, entryId: a },
      b
        ? { source: { type: "entry", entryId: b }, entryId: b }
        : { source: { type: "bye" }, entryId: null },
    ],
    ...(!b && {
      status: "completed",
      result: { outcome: "a", type: "bye" },
    }),
  });

function joinSwiss(
  { structure }: CompetitionData,
  matches: MatchData[],
  id: string,
) {
  const round = lastRound(matches);
  const rows = matches.filter(
    (match) => match.stage === "swiss" && match.round === round,
  );
  // reconcile() pairs a later round again while nobody has played in it.
  if (round > 1 && !started(rows)) return matches;
  const over = rows.every((match) => match.status === "completed");
  const bye = rows.find(isByeMatch);
  if (bye && !over)
    return matches.map((match) =>
      match === bye ? swissMatch(bye, bye.sides[0]!.entryId!, id) : match,
    );
  if (started(rows))
    return round < structure.swissRounds
      ? matches
      : "The last round is already paired, so nobody can join any more.";
  const position = Math.max(...rows.map((match) => match.position)) + 1;
  return [
    ...matches,
    swissMatch({ key: `SW-R${round}-M${position}`, round, position }, id),
  ];
}

function leaveSwiss(matches: MatchData[], id: string) {
  if (matches.some((match) => hasProgress(match) && has(match, id)))
    return PLAYED;
  const round = lastRound(matches);
  const mine = matches.find(
    (match) =>
      match.stage === "swiss" && match.round === round && has(match, id),
  );
  const rest = matches.filter((match) => !has(match, id));
  const other = mine?.sides.find((side) => side.entryId !== id)?.entryId;
  if (!mine || !other) return rest;
  // Their opponent meets whoever has the bye, or gets it.
  const bye = rest.find(
    (match) =>
      match.stage === "swiss" && match.round === round && isByeMatch(match),
  );
  return [
    ...rest.filter((match) => match !== bye),
    swissMatch(mine, other, bye?.sides[0]!.entryId ?? undefined),
  ];
}

function joinRound(
  competition: CompetitionData,
  entries: EntryData[],
  matches: MatchData[],
  id: string,
) {
  const first = matches.filter(
    (match) => match.stage === "round" && match.round === 1,
  );
  const others = matches.filter((match) => !first.includes(match));
  const slot = () => ({
    entryId: id,
    data: fieldEngine(competition.sport).empty(competition.rules),
    version: 0,
  });
  const { heatSize } = competition.structure;
  const group = entries.find((entry) => entry.id === id)?.group;
  const grouped = first.some((match) => match.group);
  const heatOf = (match: MatchData) => match.key.replace(/-T\d+$/, "");
  const smallest = first
    .filter((match) => !grouped || match.group === group)
    .reduce((x, y) => (y.field.length < x.field.length ? y : x));
  if (!grouped && heatSize && smallest.field.length >= heatSize) {
    if (!started(matches))
      return [
        ...buildHeats(
          competition,
          entries.toSorted((x, y) => x.seed - y.seed).map((entry) => entry.id),
          1,
        ),
        ...others,
      ];
    // Every heat is full, so there is one more.
    const heat = new Set(first.map(heatOf)).size + 1;
    return [
      ...matches,
      ...Array.from({ length: competition.structure.runs }, (_, run) =>
        newMatch({
          key: `RD-R1-H${heat}-T${run + 1}`,
          stage: "round",
          round: 1,
          position: first.length + run + 1,
          field: [slot()],
        }),
      ),
    ];
  }
  return matches.map((match) =>
    first.includes(match) && heatOf(match) === heatOf(smallest)
      ? {
          ...match,
          field: [...match.field, slot()],
          // It is not over before the newcomer has a result too.
          ...(match.status === "completed" && {
            status: "live" as const,
            result: null,
          }),
        }
      : match,
  );
}
