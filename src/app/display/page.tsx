import type { Metadata } from "next";
import Image from "next/image";
import { Emblem } from "@/components/brand/emblem";
import { Kite } from "@/components/brand/kite";
import { LiveRefresh } from "@/components/site/live-refresh";
import { Bracket } from "@/components/sports/bracket";
import { Leaderboard } from "@/components/sports/leaderboard";
import { MatchCard, Score } from "@/components/sports/match-card";
import { Podium } from "@/components/sports/podium";
import { RoundTable } from "@/components/sports/round-table";
import { Scoreboard } from "@/components/sports/scoreboard";
import { StandingsTable } from "@/components/sports/standings-table";
import {
  allMatches,
  liveMatches,
  nextMatches,
  recentMatches,
} from "@/lib/select";
import { formatClock, formatDay } from "@/lib/time";
import { cn, plural } from "@/lib/utils";
import { getSnapshot, type Snapshot } from "@/server/public";
import type { CompetitionView, MatchView } from "@/server/views";
import { sports } from "@/sports";
import { Fit } from "./fit";
import { Rotator, type Scene } from "./rotator";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "TV display" };

const chunk = <T,>(items: T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

const Brand = () => (
  <Image
    src="/brand/kite-games-studio.svg"
    alt="Kite Games Studio"
    width={149}
    height={40}
    className="h-12 w-auto"
  />
);

function MatchLines({
  matches,
  timezone,
}: {
  matches: MatchView[];
  timezone: string;
}) {
  return (
    <ol className="space-y-[1.2vh]">
      {matches.map((match) => (
        <li
          key={match.id}
          data-sport={match.sport}
          className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-6 rounded-lg border border-border bg-card px-6 py-[1.5vh]"
        >
          <Emblem sport={match.sport} className="size-12" />
          <span className="min-w-0">
            <span className="block truncate text-2xl font-semibold">
              {match.sides.length
                ? match.sides.map((side) => side.name).join(" v ")
                : plural(match.field.length, sports[match.sport].entryNoun)}
            </span>
            <span className="block truncate text-lg text-muted-foreground">
              {match.competition}, {match.label.toLowerCase()}
            </span>
          </span>
          <span className="text-right">
            {match.summary ? (
              <Score
                value={`${match.summary.a}-${match.summary.b}`}
                className={match.summary.a.length > 4 ? "text-2xl" : "text-4xl"}
              />
            ) : (
              <span className="score text-4xl">
                {match.scheduledAt
                  ? formatClock(match.scheduledAt, timezone)
                  : "Soon"}
              </span>
            )}
            <span className="block text-lg text-muted-foreground">
              {match.venue}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function LiveScene({
  matches,
  timezone,
}: {
  matches: MatchView[];
  timezone: string;
}) {
  const [star, ...rest] = matches;
  const cards = star!.sides.length ? rest : matches;
  return (
    <div className="grid gap-4">
      {star!.sides.length > 0 && (
        <Scoreboard match={star!} timezone={timezone} />
      )}
      {cards.length > 0 && (
        <div className="grid auto-cols-fr grid-flow-col gap-4">
          {cards.map((match) => (
            <MatchCard key={match.id} match={match} timezone={timezone} />
          ))}
        </div>
      )}
    </div>
  );
}

function tableScenes(competition: CompetitionView, timezone: string): Scene[] {
  const { id, name, sport, entries, matches } = competition;
  const scenes: Scene[] = [];
  const knockout = matches.filter((match) => match.stage === "knockout");
  const round = competition.rounds.at(-1);
  if (round) {
    const entered = new Set(
      matches
        .filter(
          (match) => match.stage === "round" && match.round === round.round,
        )
        .flatMap((match) => match.field)
        .filter((slot) => slot.entered)
        .map((slot) => slot.entryId),
    );
    scenes.push({
      key: `round:${id}`,
      title: `${name}, ${round.final ? "final round" : `round ${round.round}`}`,
      content: (
        <div className={cn("mx-auto", round.rows.length <= 8 && "max-w-4xl")}>
          <RoundTable
            columns={round.rows.length > 8 ? 2 : 1}
            table={round}
            entries={entries}
            sport={sport}
            entered={entered}
          />
        </div>
      ),
    });
  } else if (!knockout.some((match) => match.sides.every((side) => side.known)))
    // Groups matter until the knockout is filled.
    for (const [index, tables] of chunk(competition.tables, 4).entries())
      scenes.push({
        key: `table:${id}:${index}`,
        title: name,
        content: (
          <div
            className={cn(
              "mx-auto grid w-full items-start gap-[1.6vw]",
              tables.length > 1 ? "grid-cols-2" : "max-w-4xl",
            )}
          >
            {tables.map((table) => (
              <StandingsTable
                key={table.key}
                table={{ ...table, rows: table.rows.slice(0, 16) }}
                entries={entries}
                sport={sport}
                heading={competition.tables.length > 1}
              />
            ))}
          </div>
        ),
      });
  else
    scenes.push({
      key: `bracket:${id}`,
      title: name,
      content: <Bracket competition={competition} timezone={timezone} />,
    });
  return scenes;
}

function buildScenes({ event, competitions, leaderboard }: Snapshot): Scene[] {
  const { timezone, display } = event;
  const matches = allMatches(competitions);
  const weight = (match: MatchView) =>
    match.sides.length * 100 +
    (match.stage === "knockout" ? 10 : 0) +
    match.round;
  const live = liveMatches(matches).toSorted((x, y) => weight(y) - weight(x));
  const pages = Math.ceil(live.length / 4);
  const next = nextMatches(matches).slice(0, 5);
  const recent = recentMatches(matches)
    .filter((match) => match.sides.length)
    .slice(0, 5);
  const build: Record<(typeof display.sections)[number], () => Scene[]> = {
    live: () =>
      chunk(live, Math.ceil(live.length / pages)).map((list, index) => ({
        key: `live:${index}`,
        title: "Live now",
        content: <LiveScene matches={list} timezone={timezone} />,
      })),
    next: () =>
      next.length
        ? [
            {
              key: "next",
              title: "Up next",
              content: <MatchLines matches={next} timezone={timezone} />,
            },
          ]
        : [],
    results: () =>
      recent.length
        ? [
            {
              key: "results",
              title: "Latest results",
              content: <MatchLines matches={recent} timezone={timezone} />,
            },
          ]
        : [],
    standings: () =>
      competitions
        .filter((item) => item.matches.length && item.status !== "completed")
        .flatMap((item) => tableScenes(item, timezone)),
    leaderboard: () =>
      leaderboard?.length
        ? [
            {
              key: "leaderboard",
              title: "Championship",
              content: (
                <div className="mx-auto w-full max-w-4xl">
                  <Leaderboard rows={leaderboard.slice(0, 8)} />
                </div>
              ),
            },
          ]
        : [],
    winners: () =>
      competitions
        .filter((item) => item.status === "completed")
        .map((item) => ({
          key: `winner:${item.id}`,
          title: `${item.name} is decided`,
          content: (
            <div className="grid grid-cols-[1fr_1.7fr] items-center gap-[2vw]">
              <Kite tone="gold" className="h-[74vh] w-full" />
              <Fit>
                <Podium competition={item} />
              </Fit>
            </div>
          ),
        })),
  };
  return display.sections
    .flatMap((section) => build[section]())
    .map((scene) =>
      scene.key.startsWith("winner:")
        ? scene
        : { ...scene, content: <Fit>{scene.content}</Fit> },
    );
}

export default async function DisplayPage() {
  const snapshot = await getSnapshot();
  const scenes = snapshot ? buildScenes(snapshot) : [];
  return (
    <main>
      {snapshot && scenes.length > 0 ? (
        <Rotator
          scenes={scenes}
          seconds={snapshot.event.display.seconds}
          timezone={snapshot.event.timezone}
          message={
            snapshot.event.display.message ||
            `${snapshot.event.title}${snapshot.event.venue ? `, ${snapshot.event.venue}` : ""}`
          }
          brand={<Brand />}
        />
      ) : (
        <div
          data-tv
          className="page grid h-dvh grid-cols-[3fr_2fr] items-center gap-8"
        >
          <div>
            <Brand />
            <h1 className="mt-10 text-display">
              {snapshot?.event.title ?? "Kite Championship"}
            </h1>
            <p className="mt-6 text-2xl text-muted-foreground">
              {snapshot
                ? formatDay(snapshot.event.date)
                : "The next championship will be announced here."}
            </p>
          </div>
          <Kite className="h-[70vh] w-full" />
        </div>
      )}
      <LiveRefresh revision={snapshot?.revision ?? "none"} />
    </main>
  );
}
