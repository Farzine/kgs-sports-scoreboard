import { buildGroupHeats, buildHeats, nextGroups } from "./draw";
import { computeRound } from "./field";
import { computeStandings, openTies } from "./standings";
import { pairSwissRound } from "./swiss";
import {
  groupCut,
  hasProgress,
  loserOf,
  newMatch,
  sameEntries,
  winnerOf,
  type CompetitionData,
  type EntryData,
  type MatchData,
  type SideSlot,
  type Source,
} from "./types";

export interface Tie {
  /** Where the organiser's decision is stored. */
  key: string;
  label: string;
  entryIds: string[];
}

export interface Reconciliation {
  /** Every match as it should be. */
  matches: MatchData[];
  created: string[];
  changed: string[];
  removed: string[];
  /** Matches whose entered scores are lost by this change. */
  discards: string[];
  /** Ties an organiser has to settle before anyone can move on. */
  ties: Tie[];
}

/** One side of a bracket match, and who belongs there by the results. */
interface Place {
  side: SideSlot;
  own: { entryId: string | null; bye: boolean };
}

/**
 * Works out who belongs in every match from the results so far. It is the only
 * code that moves anyone to another match. Running it twice changes nothing.
 */
export function reconcile(
  competition: CompetitionData,
  entries: EntryData[],
  before: MatchData[],
): Reconciliation {
  const matches = new Map(
    before.map((match) => [match.key, structuredClone(match)]),
  );
  const discards = new Set<string>();
  const ties: Tie[] = [];

  function remove(match: MatchData) {
    if (hasProgress(match)) discards.add(match.key);
    matches.delete(match.key);
  }

  if (competition.format === "swiss") reconcileSwiss();
  else if (competition.format === "rounds") reconcileRounds();
  else reconcileKnockout();

  const original = new Map(before.map((match) => [match.key, match]));
  const created: string[] = [];
  const changed: string[] = [];
  for (const [key, match] of matches) {
    const old = original.get(key);
    if (!old) created.push(key);
    else if (JSON.stringify(old) !== JSON.stringify(match)) changed.push(key);
  }
  return {
    matches: [...matches.values()],
    created,
    changed,
    removed: before.map((m) => m.key).filter((key) => !matches.has(key)),
    discards: [...discards],
    ties,
  };

  function reconcileKnockout() {
    const places = groupPlaces();
    const knockout = [...matches.values()]
      .filter((match) => match.stage === "knockout")
      .sort(
        (x, y) =>
          x.round - y.round || Number(x.thirdPlace) - Number(y.thirdPlace),
      );

    const resolve = (
      source: Source,
    ): { entryId: string | null; bye: boolean } => {
      switch (source.type) {
        case "entry":
          return { entryId: source.entryId, bye: false };
        case "bye":
          return { entryId: null, bye: true };
        case "group":
          return {
            entryId: places.get(source.group)?.[source.place - 1] ?? null,
            bye: false,
          };
        case "winner":
          return {
            entryId: winnerOf(matches.get(source.matchKey)!),
            bye: false,
          };
        case "loser": {
          const from = matches.get(source.matchKey)!;
          return {
            entryId: loserOf(from),
            bye: from.result?.type === "bye",
          };
        }
      }
    };

    // Every source of a round lies in an earlier one, so a round is settled at
    // once: a place set by hand gives way where the results say otherwise.
    const rounds = Map.groupBy(knockout, (match) => match.round);
    for (const round of rounds.values()) {
      const places = round.flatMap((match) =>
        match.sides.map((side) => ({ side, own: resolve(side.source) })),
      );
      settleByHand(places);
      for (const match of round) settleMatch(match, places);
    }
    reconcileFinal();
  }

  /** Nobody can be in two places of one round. The results count then. */
  function settleByHand(places: Place[]) {
    const inPlace = ({ side, own }: Place) => side.fixed ?? own.entryId;
    for (const { side, own } of places)
      if (side.fixed === own.entryId) delete side.fixed;
    for (;;) {
      const twice = places.find(
        (place) =>
          place.side.fixed &&
          places.some(
            (other) => other !== place && inPlace(other) === place.side.fixed,
          ),
      );
      if (!twice) return;
      delete twice.side.fixed;
    }
  }

  function settleMatch(match: MatchData, places: Place[]) {
    const wanted = match.sides.map((side) =>
      side.fixed
        ? { entryId: side.fixed, bye: false }
        : places.find((place) => place.side === side)!.own,
    );
    const moved = match.sides.some(
      (side, index) => side.entryId !== wanted[index]!.entryId,
    );
    if (moved) {
      if (hasProgress(match)) discards.add(match.key);
      match.sides.forEach((side, index) => {
        side.entryId = wanted[index]!.entryId;
      });
      match.status = "scheduled";
      match.score = null;
      match.result = null;
    }

    const byeAt = wanted.findIndex((side) => side.bye);
    const through = byeAt === 0 ? "b" : "a";
    const waiting = match.sides[byeAt === 0 ? 1 : 0]?.entryId;
    if (byeAt !== -1 && waiting) {
      match.status = "completed";
      match.result = { outcome: through, type: "bye" };
    } else if (match.result?.type === "bye") {
      match.status = "scheduled";
      match.result = null;
    }
  }

  /**
   * Double elimination: the player from the lower bracket has to win twice. A
   * second match exists only after they won the first.
   */
  function reconcileFinal() {
    const first = matches.get("KO-F1");
    const second = matches.get("KO-F2");
    const level =
      first?.status === "completed" && first.result?.outcome === "b";
    if (second && !level) remove(second);
    if (level && !second)
      matches.set(
        "KO-F2",
        newMatch({
          key: "KO-F2",
          stage: "knockout",
          round: first.round + 1,
          position: 1,
          sides: [
            {
              source: { type: "loser", matchKey: "KO-F1" },
              entryId: loserOf(first),
            },
            {
              source: { type: "winner", matchKey: "KO-F1" },
              entryId: winnerOf(first),
            },
          ],
        }),
      );
  }

  /** Finishing order of every group that is complete and has no open tie. */
  function groupPlaces() {
    const places = new Map<string, string[]>();
    const groups = Map.groupBy(
      entries.filter((entry) => entry.group),
      (entry) => entry.group!,
    );
    const needed =
      competition.format === "round_robin"
        ? 3
        : competition.structure.qualifiersPerGroup;
    for (const [group, members] of groups) {
      const played = [...matches.values()].filter(
        (match) => match.stage === "group" && match.group === group,
      );
      if (!played.length || played.some((m) => m.status !== "completed"))
        continue;
      const key = `group:${group}`;
      const rows = computeStandings(
        competition,
        members.map((entry) => entry.id),
        played,
        key,
      );
      const open = openTies(rows, needed);
      if (open.length) {
        const label =
          competition.format === "round_robin"
            ? "Final table"
            : `Group ${group}`;
        ties.push(...open.map((entryIds) => ({ key, label, entryIds })));
      } else {
        places.set(
          group,
          rows.map((row) => row.entryId),
        );
      }
    }
    return places;
  }

  function reconcileSwiss() {
    const roundOf = (round: number) =>
      [...matches.values()].filter(
        (match) => match.stage === "swiss" && match.round === round,
      );
    const { swissRounds } = competition.structure;

    for (let round = 1; round <= swissRounds; round++) {
      const existing = roundOf(round);
      // Once a round has started its pairings stand, whatever changes before it.
      if (existing.some(hasProgress)) continue;
      // The first round is the draw, which an organiser may have made by hand.
      if (round === 1 && existing.length) continue;

      const history = [...matches.values()].filter(
        (match) => match.stage === "swiss" && match.round < round,
      );
      if (history.some((match) => match.status !== "completed")) {
        existing.forEach(remove);
        continue;
      }
      const paired = pairSwissRound(competition, entries, history, round);
      const same =
        JSON.stringify(existing.map(pairKey)) ===
        JSON.stringify(paired.map(pairKey));
      if (same) continue;
      existing.forEach(remove);
      paired.forEach((match) => matches.set(match.key, match));
    }

    const all = [...matches.values()].filter((m) => m.stage === "swiss");
    const last = all.filter((match) => match.round === swissRounds);
    if (last.length && all.every((match) => match.status === "completed")) {
      const rows = computeStandings(
        competition,
        entries.map((entry) => entry.id),
        all,
        "swiss",
      );
      for (const entryIds of openTies(rows, 3))
        ties.push({ key: "swiss", label: "Final table", entryIds });
    }
  }

  function reconcileRounds() {
    const roundOf = (round: number) =>
      [...matches.values()].filter(
        (match) => match.stage === "round" && match.round === round,
      );
    const dropFrom = (round: number) =>
      [...matches.values()]
        .filter((match) => match.stage === "round" && match.round >= round)
        .forEach(remove);

    for (let round = 1; roundOf(round).length > 0; round++) {
      const table = computeRound(competition, round, [...matches.values()]);
      for (const entryIds of table.openTies) {
        const { group } = table.rows.find((r) => r.entryId === entryIds[0])!;
        ties.push({
          key: `round:${round}`,
          label: group ? `Group ${group}, round ${round}` : `Round ${round}`,
          entryIds,
        });
      }
      const qualified = table.rows.filter((row) => row.qualified);
      const through = qualified.map((row) => row.entryId);
      const goesOn =
        table.complete &&
        !table.final &&
        !table.openTies.length &&
        through.length > 1;
      if (!goesOn) {
        dropFrom(round + 1);
        break;
      }
      // Who is in which group may have been changed by an organiser.
      const next = new Set(
        roundOf(round + 1).flatMap((match) =>
          match.field.map((slot) => slot.entryId),
        ),
      );
      if (next.size !== through.length || through.some((id) => !next.has(id))) {
        dropFrom(round + 1);
        const cut = groupCut(competition);
        const heats = cut
          ? buildGroupHeats(
              competition,
              nextGroups(cut, round + 1, qualified),
              round + 1,
            )
          : buildHeats(competition, through, round + 1);
        heats.forEach((match) => matches.set(match.key, match));
      }
    }
  }
}

/** Ties an organiser has settled. Without the decision they would be open. */
export function settledTies(
  competition: CompetitionData,
  entries: EntryData[],
  matches: MatchData[],
): Tie[] {
  return Object.entries(competition.tieDecisions).flatMap(([key, orders]) =>
    orders.flatMap((order) => {
      const { ties } = reconcile(
        {
          ...competition,
          tieDecisions: {
            ...competition.tieDecisions,
            [key]: orders.filter((item) => item !== order),
          },
        },
        entries,
        matches,
      );
      const tie = ties.find(
        (item) => item.key === key && sameEntries(item.entryIds, order),
      );
      return tie ? [{ ...tie, entryIds: order }] : [];
    }),
  );
}

const pairKey = (match: MatchData) => [
  match.key,
  ...match.sides.map((side) => side.entryId),
];
