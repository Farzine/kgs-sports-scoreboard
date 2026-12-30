import "server-only";
import {
  bySport,
  sports,
  type DuelSummary,
  type Format,
  type Side,
  type Sport,
} from "@/sports";
import { computeRound, type RoundTable } from "@/tournament/field";
import {
  knockoutRounds,
  matchLabel,
  numberedSource,
  roundName,
  roundLabel,
  sourceLabel,
} from "@/tournament/labels";
import { matchNumbers } from "@/tournament/numbers";
import { computePlacements, type Placement } from "@/tournament/placements";
import { reconcile, settledTies, type Tie } from "@/tournament/reconcile";
import { computeStandings, type StandingRow } from "@/tournament/standings";
import {
  hasProgress,
  type MatchResult,
  type MatchStatus,
  type Stage,
  type Structure,
} from "@/tournament/types";
import {
  Competitions,
  Entries,
  Matches,
  Participants,
  Teams,
  type CompetitionDoc,
  type EntryDoc,
  type MatchDoc,
  type ParticipantDoc,
  type TeamDoc,
} from "./models";
import { byId, entryName, matchData, toCompetitionData, toId } from "./records";

export interface PersonView {
  id: string;
  name: string;
  department: string;
  imageUrl: string;
}

export interface EntryView {
  id: string;
  name: string;
  seed: number;
  group: string | null;
  people: PersonView[];
}

export interface SideView {
  entryId: string | null;
  /** The player, or where the player will come from. */
  name: string;
  known: boolean;
  source: string;
  /** Chosen by an organiser instead of the results. */
  fixed: boolean;
  /** Key of the match this place depends on. */
  from: string | null;
}

export interface FieldEntryView {
  entryId: string;
  /** Place in the round so far, over all heats. Null without a result. */
  rank: number | null;
  name: string;
  primary: string;
  detail?: string;
  valid: boolean;
  entered: boolean;
  version: number;
  data: unknown;
}

export interface MatchView {
  id: string;
  key: string;
  competitionId: string;
  sport: Sport;
  competition: string;
  label: string;
  /** The label without the number of the match. */
  roundName: string;
  /** Its number in the bracket, where matches have one. */
  number: number | null;
  stage: Stage;
  round: number;
  group: string | null;
  position: number;
  thirdPlace: boolean;
  status: MatchStatus;
  result: MatchResult | null;
  winner: Side | null;
  version: number;
  venue: string;
  note: string;
  scheduledAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  sides: SideView[];
  summary: DuelSummary | null;
  field: FieldEntryView[];
  score: unknown;
}

export interface TableView {
  key: string;
  name: string;
  /** Places that go through, or 0. */
  qualifiers: number;
  complete: boolean;
  rows: StandingRow[];
}

export interface CompetitionView {
  id: string;
  sport: Sport;
  name: string;
  slug: string;
  description: string;
  format: Format;
  entryKind: CompetitionDoc["entryKind"];
  status: CompetitionDoc["status"];
  published: boolean;
  venue: string;
  startsAt: string | null;
  matchMinutes: number;
  rulesText: string;
  rules: unknown;
  structure: Structure;
  allowRepeatEntries: boolean;
  entries: EntryView[];
  matches: MatchView[];
  tables: TableView[];
  rounds: RoundTable[];
  knockoutRounds: number;
  placements: Placement[];
  /** Ties an organiser has to settle. */
  ties: Tie[];
  /** Ties an organiser has put in order. */
  settled: Tie[];
  /** Everything is played and settled, so the results can be confirmed. */
  decided: boolean;
  /** Someone has entered a score. */
  started: boolean;
}

const iso = (date: Date | null) => date && date.toISOString();

export function buildCompetition(
  doc: CompetitionDoc,
  entryDocs: EntryDoc[],
  matchDocs: MatchDoc[],
  people: Map<string, ParticipantDoc>,
  teams: Map<string, TeamDoc>,
): CompetitionView {
  const data = toCompetitionData(doc);
  const sport = sports[doc.sport];
  const id = String(doc._id);

  const entries = entryDocs.map((entry): EntryView => ({
    id: String(entry._id),
    name: entryName(entry, people, teams),
    seed: entry.seed,
    group: entry.group,
    people: entry.participantIds.flatMap((personId) => {
      const person = people.get(String(personId));
      return person
        ? [
            {
              id: String(person._id),
              name: person.name,
              department: person.department,
              imageUrl: person.imageUrl,
            },
          ]
        : [];
    }),
  }));
  const names = new Map(entries.map((entry) => [entry.id, entry.name]));
  const nameOf = (entryId: string) => names.get(entryId) ?? "Unknown";

  const raw = matchDocs.map(matchData);
  const lastRound = knockoutRounds(raw);
  const inBracket = matchNumbers(doc.sport, raw);
  const knockoutLabels = raw
    .filter((match) => match.stage === "knockout")
    .map((match) => ({
      match,
      label: matchLabel(match, lastRound).toLowerCase(),
    }));
  const numbers = new Map(
    knockoutLabels.map(({ match, label }) => {
      const alone =
        knockoutLabels.filter((item) => item.label === label).length === 1;
      return [match.key, alone ? label : `${label} ${match.position}`];
    }),
  );

  const roundCount =
    doc.format === "rounds"
      ? Math.max(0, ...raw.map((match) => match.round))
      : 0;
  const rounds = Array.from({ length: roundCount }, (_, index) =>
    computeRound(data, index + 1, raw),
  );
  const rankOf = (round: number, entryId: string) =>
    rounds[round - 1]!.rows.find((row) => row.entryId === entryId)!.rank;

  const matches = matchDocs.map((match, index): MatchView => {
    const row = raw[index]!;
    const bye = match.result?.type === "bye";
    // A round robin is one group, so its letter means nothing to anyone.
    const shown = doc.format === "round_robin" ? { ...row, group: null } : row;
    const label =
      match.stage === "round"
        ? roundLabel(row, data.structure)
        : matchLabel(shown, lastRound, inBracket);
    return {
      id: String(match._id),
      key: match.key,
      competitionId: id,
      sport: doc.sport,
      competition: doc.name,
      label,
      roundName:
        match.stage === "round"
          ? label
          : roundName(shown, lastRound, inBracket),
      number: inBracket.get(match.key) ?? null,
      stage: match.stage,
      round: match.round,
      group: match.group,
      position: match.position,
      thirdPlace: match.thirdPlace,
      status: match.status,
      result: row.result,
      winner:
        row.result?.outcome === "a" || row.result?.outcome === "b"
          ? row.result.outcome
          : null,
      version: match.version,
      venue: match.venue,
      note: match.note,
      scheduledAt: iso(match.scheduledAt),
      startedAt: iso(match.startedAt),
      completedAt: iso(match.completedAt),
      sides: row.sides.map((side) => {
        const source = inBracket.size
          ? numberedSource(side.source, raw, inBracket)
          : sourceLabel(
              side.source,
              (key) => numbers.get(key) ?? "earlier match",
            );
        return {
          entryId: side.entryId,
          known: side.entryId !== null,
          name: side.entryId ? nameOf(side.entryId) : source,
          source,
          fixed: Boolean(side.fixed),
          from: "matchKey" in side.source ? side.source.matchKey : null,
        };
      }),
      summary:
        row.sides.length && row.score !== null && !bye && sport.duel
          ? sport.duel.summary(row.score, data.rules)
          : null,
      field: row.field
        .map((slot) => ({
          entryId: slot.entryId,
          name: nameOf(slot.entryId),
          rank: slot.version > 0 ? rankOf(row.round, slot.entryId) : null,
          ...sport.field!.summary(slot.data, data.rules),
          entered: slot.version > 0,
          version: slot.version,
          data: slot.data,
        }))
        .sort((x, y) => (x.rank ?? Infinity) - (y.rank ?? Infinity) || 0),
      score: row.score,
    };
  });

  const tables: TableView[] = [];
  const swiss = raw.filter((match) => match.stage === "swiss");
  if (swiss.length)
    tables.push({
      key: "swiss",
      name: "Standings",
      qualifiers: 0,
      complete: doc.status === "completed",
      rows: computeStandings(data, [...names.keys()], swiss, "swiss"),
    });
  const groups = Map.groupBy(
    // Groups can be arranged before the draw, which is not public yet.
    // The groups of ranked rounds are in `rounds`.
    entries.filter(
      (entry) => entry.group && raw.length && doc.format !== "rounds",
    ),
    (entry) => entry.group!,
  );
  for (const [group, members] of [...groups].sort(([x], [y]) =>
    x.localeCompare(y),
  )) {
    const played = raw.filter((match) => match.group === group);
    tables.push({
      key: `group:${group}`,
      name: doc.format === "round_robin" ? "Standings" : `Group ${group}`,
      qualifiers:
        doc.format === "groups_knockout" ? doc.structure.qualifiersPerGroup : 0,
      complete:
        played.length > 0 && played.every((m) => m.status === "completed"),
      rows: computeStandings(
        data,
        members.map((entry) => entry.id),
        played,
        `group:${group}`,
      ),
    });
  }

  return {
    id,
    sport: doc.sport,
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
    format: doc.format,
    entryKind: doc.entryKind,
    status: doc.status,
    published: doc.published,
    venue: doc.venue,
    startsAt: iso(doc.startsAt),
    matchMinutes: doc.matchMinutes,
    rulesText: sport.describeRules(data.rules, doc.format),
    rules: data.rules,
    structure: data.structure,
    allowRepeatEntries: doc.allowRepeatEntries,
    entries,
    matches,
    tables,
    rounds,
    knockoutRounds: lastRound,
    placements: doc.placements,
    ties: reconcile(data, entries, raw).ties,
    settled: settledTies(data, entries, raw),
    decided: computePlacements(data, entries, raw).complete,
    started: raw.some(hasProgress),
  };
}

/**
 * Loads every competition of an event, or only the published ones: the most
 * important sport first, then by starting time.
 */
export async function loadCompetitions(
  eventId: string,
  onlyPublished: boolean,
): Promise<CompetitionView[]> {
  const scope = { eventId: toId(eventId) };
  // All at once: the time is one round trip to the database, not two.
  const [docs, entries, matches, people, teams] = await Promise.all([
    Competitions.find({ ...scope, ...(onlyPublished && { published: true }) })
      .sort({ startsAt: 1, _id: 1 })
      .lean(),
    Entries.find(scope).sort({ seed: 1 }).lean(),
    Matches.find(scope).sort({ round: 1, position: 1 }).lean(),
    // No email address: this data can reach public pages.
    Participants.find(scope).select("-email").lean(),
    Teams.find(scope).lean(),
  ]);
  const byCompetition = <T extends { competitionId: unknown }>(rows: T[]) =>
    Map.groupBy(rows, (row) => String(row.competitionId));
  const entryMap = byCompetition(entries);
  const matchMap = byCompetition(matches);
  const peopleMap = byId(people) as Map<string, ParticipantDoc>;
  const teamMap = byId(teams);
  return docs
    .sort(bySport)
    .map((doc) =>
      buildCompetition(
        doc,
        entryMap.get(String(doc._id)) ?? [],
        matchMap.get(String(doc._id)) ?? [],
        peopleMap,
        teamMap,
      ),
    );
}
