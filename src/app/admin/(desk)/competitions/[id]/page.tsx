import { ClipboardPen, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BracketEditor,
  EditMatchButton,
} from "@/components/admin/bracket-editor";
import { CompetitionForm } from "@/components/admin/competition-form";
import {
  DangerZone,
  EntriesDesk,
  LateEntries,
  PublishButton,
  SwapPlayers,
} from "@/components/admin/entries-desk";
import { GroupBoard } from "@/components/admin/group-board";
import { PageTitle } from "@/components/admin/page-title";
import { Empty } from "@/components/site/section";
import { Bracket } from "@/components/sports/bracket";
import { MatchGrid } from "@/components/sports/match-card";
import { Standings } from "@/components/sports/tables";
import { Button } from "@/components/ui/button";
import { LinkTabs } from "@/components/ui/tabs";
import { COMPETITION_STATUS_LABELS } from "@/lib/constants";
import { bySchedule, isBye, sportPath } from "@/lib/select";
import { toLocalInput } from "@/lib/time";
import { listParticipants } from "@/server/participants";
import { getDesk } from "@/server/workspace";
import { formatName, sports } from "@/sports";
import { arrangedGroups, drawProblem } from "@/tournament/draw";
import { groupCut } from "@/tournament/types";

export const metadata: Metadata = { title: "Competition" };

export default async function CompetitionPage({
  params,
  searchParams,
}: PageProps<"/admin/competitions/[id]">) {
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  const { user, event, competitions, canManage } = await getDesk();
  const competition = competitions.find((item) => item.id === id);
  if (!competition) notFound();
  const { matches, entries, sport, format, name } = competition;
  const drawn = matches.length > 0;
  const target = { id, name };
  const { groupCount, qualifiersPerGroup } = competition.structure;
  const cut = groupCut(competition);
  const groups =
    format === "groups_knockout" || cut
      ? [...arrangedGroups(entries, cut ? cut.groups[0]! : groupCount).values()]
      : null;
  const base = `/admin/competitions/${id}`;
  const current = tab === "settings" && canManage ? "settings" : "draw";

  return (
    <>
      <PageTitle
        title={name}
        actions={
          <>
            {drawn && (
              <Button asChild variant="secondary">
                <Link href={`/admin/matches?competition=${id}`}>
                  <ClipboardPen aria-hidden /> Enter scores
                </Link>
              </Button>
            )}
            {competition.published && (
              <Button asChild variant="secondary">
                <Link href={sportPath(competition)}>
                  <ExternalLink aria-hidden /> Public page
                </Link>
              </Button>
            )}
            {canManage && (
              <PublishButton
                competition={target}
                published={competition.published}
              />
            )}
          </>
        }
      >
        {sports[sport].name},{" "}
        {formatName(format, competition.structure).toLowerCase()}.{" "}
        {COMPETITION_STATUS_LABELS[competition.status]},{" "}
        {competition.published ? "public" : "hidden from the public"}.
      </PageTitle>
      <LinkTabs
        label="Competition"
        current={current}
        className="mb-6"
        tabs={[
          {
            key: "draw",
            name: drawn ? "Draw" : "Entries and draw",
            href: base,
          },
          ...(canManage
            ? [
                {
                  key: "settings",
                  name: "Settings",
                  href: `${base}?tab=settings`,
                },
              ]
            : []),
        ]}
      />
      {current === "settings" ? (
        <>
          <CompetitionForm
            sport={sport}
            competition={{
              id,
              name,
              description: competition.description,
              venue: competition.venue,
              startsAt: toLocalInput(competition.startsAt, event.timezone),
              matchMinutes: competition.matchMinutes,
              format,
              entryKind: competition.entryKind,
              allowRepeatEntries: competition.allowRepeatEntries,
              rules: competition.rules as Record<string, unknown>,
              structure: competition.structure,
            }}
            locks={{
              draw: drawn,
              started: competition.started,
              entries: entries.length > 0,
            }}
          />
          <DangerZone competition={target} drawn={drawn} />
        </>
      ) : drawn ? (
        await renderDraw()
      ) : canManage ? (
        await renderEntries()
      ) : (
        <Empty>The draw has not been made yet.</Empty>
      )}
    </>
  );

  /** Participants of the event who can still be added. */
  async function freePeople() {
    const { participants } = await listParticipants(user, event.id);
    const inside = new Set(
      competition!.allowRepeatEntries
        ? []
        : entries.flatMap((entry) => entry.people.map((person) => person.id)),
    );
    return participants
      .filter(
        (person) => person.status !== "withdrawn" && !inside.has(person.id),
      )
      .map(({ id, name, department }) => ({ id, name, department }));
  }

  async function renderEntries() {
    return (
      <EntriesDesk
        competition={target}
        kind={competition!.entryKind}
        format={format}
        entries={entries}
        people={await freePeople()}
        problem={drawProblem(competition!, entries)}
        canShuffle={
          !drawProblem(
            competition!,
            entries.map((entry) => ({ ...entry, group: null })),
          )
        }
        groups={groups}
        qualifiers={cut?.through ?? qualifiersPerGroup}
        size={cut?.size}
      />
    );
  }

  /** The groups of the round that comes next, until somebody has a result. */
  function renderRoundGroups() {
    const round = competition!.rounds.at(-1)?.round ?? 0;
    const heats = matches.filter((match) => match.round === round);
    const letters = [...new Set(heats.map((match) => match.group))];
    if (
      !cut ||
      letters.length < 2 ||
      heats.some(
        (match) =>
          match.status !== "scheduled" ||
          match.field.some((slot) => slot.entered),
      )
    )
      return null;
    // Every run has the same groups.
    const drivers = letters.map((letter) =>
      heats
        .find((match) => match.group === letter)!
        .field.map((slot) => slot.entryId),
    );
    return (
      <GroupBoard
        key={round}
        competitionId={id}
        groups={drivers}
        names={Object.fromEntries(
          entries.map((entry) => [entry.id, entry.name]),
        )}
        qualifiers={cut.through}
        drawn
        size={
          round === 1
            ? cut.size
            : Math.ceil(drivers.flat().length / drivers.length)
        }
        round={round}
        title={`Round ${round} groups`}
      />
    );
  }

  async function renderDraw() {
    const places = matches.flatMap((match) =>
      match.stage === "knockout" && match.round === 1
        ? match.sides.flatMap((side, index) =>
            !side.from && side.name !== "Bye"
              ? [
                  {
                    name: side.name,
                    matchId: match.id,
                    version: match.version,
                    side: index ? ("b" as const) : ("a" as const),
                  },
                ]
              : [],
          )
        : [],
    );
    const extras = matches.filter((match) => match.stage === "extra");
    const knockout = matches.some((match) => match.stage === "knockout");
    const arranging = groups && !cut && canManage && !competition!.started;
    const roundGroups = canManage && renderRoundGroups();
    // The groups have their own buttons to remove somebody.
    const onBoard =
      arranging || (roundGroups && competition!.rounds.length === 1);
    return (
      <div className="space-y-10">
        {canManage && (
          <LateEntries
            competition={target}
            kind={competition!.entryKind}
            entries={entries}
            people={await freePeople()}
            groups={groups?.length ?? 0}
            listed={!onBoard}
          />
        )}
        {roundGroups}
        {arranging && (
          <GroupBoard
            competitionId={id}
            groups={groups}
            names={Object.fromEntries(
              entries.map((entry) => [entry.id, entry.name]),
            )}
            qualifiers={qualifiersPerGroup}
            drawn
          />
        )}
        {!arranging &&
          (competition!.tables.length > 0 ||
            competition!.rounds.length > 0) && (
            <Standings competition={competition!} />
          )}
        {knockout && (
          <section>
            <h2 className="mb-1 text-xl">Bracket</h2>
            {canManage ? (
              <BracketEditor
                entries={entries.map(({ id, name }) => ({ id, name }))}
                matches={matches
                  .filter((match) => match.stage === "knockout")
                  .map((match) => ({
                    id: match.id,
                    version: match.version,
                    label: match.label,
                    round: match.round,
                    at: toLocalInput(match.scheduledAt, event.timezone),
                    venue: match.venue,
                    hasScore:
                      match.status !== "scheduled" || match.score !== null,
                    follows: match.key === "KO-F2",
                    sides: match.sides.map(
                      ({ entryId, name, source, fixed }) => ({
                        entryId,
                        name,
                        source,
                        fixed,
                        bye: name === "Bye",
                      }),
                    ),
                  }))}
              >
                <p className="mb-5 text-muted-foreground">
                  Choose a match to change its players, time or place.
                </p>
                <Bracket
                  competition={competition!}
                  timezone={event.timezone}
                  Edit={EditMatchButton}
                />
              </BracketEditor>
            ) : (
              <Bracket competition={competition!} timezone={event.timezone} />
            )}
          </section>
        )}
        {canManage &&
          !matches.some(
            (match) =>
              match.stage === "knockout" &&
              match.status !== "scheduled" &&
              !isBye(match),
          ) &&
          // The names can be changed in the bracket itself.
          matches.some((match) =>
            match.sides.some((side) => !side.known && !side.from),
          ) &&
          places.length > 1 && (
            <section>
              <h2 className="mb-3 text-xl">Change who meets in the knockout</h2>
              <SwapPlayers places={places} />
            </section>
          )}
        {!knockout && (
          <section>
            <h2 className="mb-4 text-xl">Matches</h2>
            <MatchGrid
              matches={bySchedule(matches)}
              timezone={event.timezone}
              context="round"
              href={(match) => `/admin/matches?m=${match.id}`}
            />
          </section>
        )}
        {knockout && extras.length > 0 && (
          <section>
            <h2 className="mb-4 text-xl">Extra matches</h2>
            <MatchGrid
              matches={extras}
              timezone={event.timezone}
              context="round"
              href={(match) => `/admin/matches?m=${match.id}`}
            />
          </section>
        )}
      </div>
    );
  }
}
