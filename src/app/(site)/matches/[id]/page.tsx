import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageMotion } from "@/components/site/page-motion";
import { MatchGrid } from "@/components/sports/match-card";
import {
  Facts,
  MatchDetails,
  RunDetails,
} from "@/components/sports/match-details";
import { RoundTable } from "@/components/sports/round-table";
import { Scoreboard } from "@/components/sports/scoreboard";
import { STATUS_LABELS } from "@/components/ui/badge";
import { isBye, recentMatches, sportPath } from "@/lib/select";
import { formatDateTime } from "@/lib/time";
import { groupTables } from "@/tournament/field";
import { getSnapshot } from "@/server/public";
import type { MatchView } from "@/server/views";
import { inText } from "@/lib/utils";

type Props = PageProps<"/matches/[id]">;

async function find(params: Props["params"]) {
  const { id } = await params;
  const snapshot = await getSnapshot();
  for (const competition of snapshot?.competitions ?? []) {
    const match = competition.matches.find((item) => item.id === id);
    if (match) return { match, competition, event: snapshot!.event };
  }
  return null;
}

const title = (match: MatchView) =>
  match.sides.length
    ? match.sides.map((side) => side.name).join(" v ")
    : `${match.competition}, ${inText(match.label)}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find(params);
  return found ? { title: title(found.match) } : {};
}

export default async function MatchPage({ params }: Props) {
  const found = await find(params);
  if (!found) notFound();
  const { match, competition, event } = found;
  const { timezone } = event;
  const round =
    match.stage === "round" ? competition.rounds[match.round - 1] : undefined;
  const table =
    round &&
    (groupTables(round).find(({ group }) => group === match.group) ?? round);

  // Where the winner and the loser play next.
  const onward = competition.matches.flatMap((item) =>
    item.sides
      .filter((side) => side.from === match.key)
      .map((side): [string, React.ReactNode] => [
        side.source.startsWith("Loser") ? "Loser goes to" : "Winner goes to",
        <Link
          key={item.id}
          href={`/matches/${item.id}`}
          className="text-primary underline-offset-4 hover:underline"
        >
          {item.label}
        </Link>,
      ]),
  );
  const players = match.sides.flatMap((side) => side.entryId ?? []);
  const order = (item: MatchView) =>
    (item.stage === "knockout" ? 1000 : 0) + item.round;
  const earlier = recentMatches(competition.matches).filter(
    (item) =>
      order(item) < order(match) &&
      item.sides.some((side) => side.entryId && players.includes(side.entryId)),
  );

  return (
    <PageMotion>
      <div
        className="page max-w-5xl pt-6 lg:pt-10"
        data-sport={match.sport}
        data-page-sport={match.sport}
      >
        <p className="mb-3">
          <Link
            href={sportPath(competition)}
            className="group inline-flex min-h-11 items-center gap-1 font-semibold text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft
              className="size-5 transition-transform group-hover:-translate-x-1"
              aria-hidden
            />
            All of {competition.name}
          </Link>
        </p>
        <h1
          className={match.sides.length ? "sr-only" : "mb-8 sporty text-title"}
        >
          {title(match)}
        </h1>
        {match.sides.length > 0 && !isBye(match) && (
          <Scoreboard match={match} timezone={timezone} />
        )}
        {isBye(match) && (
          <p className="text-lg">
            {match.sides.find((side) => side.known)?.name} has a bye and goes
            straight to the next round.
          </p>
        )}
        {table && (
          <RoundTable
            table={table}
            entries={competition.entries}
            sport={match.sport}
            entered={
              new Set(
                competition.matches
                  .filter((item) => item.round === match.round)
                  .flatMap((item) => item.field)
                  .filter((slot) => slot.entered)
                  .map((slot) => slot.entryId),
              )
            }
          />
        )}
        <div className="mt-12 space-y-14">
          <MatchDetails match={match} rules={competition.rules} />
          <RunDetails match={match} />
          <section>
            <h2 className="mb-2 sporty text-heading">About this match</h2>
            <Facts
              items={[
                ["Status", STATUS_LABELS[match.status]],
                ...(match.scheduledAt
                  ? ([
                      [
                        "Planned for",
                        formatDateTime(match.scheduledAt, timezone),
                      ],
                    ] as [string, string][])
                  : []),
                ...(match.venue
                  ? ([["Where", match.venue]] as [string, string][])
                  : []),
                ["Rules", competition.rulesText],
                ...onward,
              ]}
            />
          </section>
          {earlier.length > 0 && (
            <section>
              <h2 className="mb-4 sporty text-heading">How they got here</h2>
              <MatchGrid
                matches={earlier.slice(0, 9)}
                timezone={timezone}
                context="round"
              />
            </section>
          )}
        </div>
      </div>
    </PageMotion>
  );
}
