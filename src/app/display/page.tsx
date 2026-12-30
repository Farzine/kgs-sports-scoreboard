import type { Metadata } from "next";
import Image from "next/image";
import { Kite } from "@/components/brand/kite";
import { SportObject } from "@/components/brand/live-object";
import { LiveRefresh } from "@/components/site/live-refresh";
import { Bracket } from "@/components/sports/bracket";
import { MatchCard } from "@/components/sports/match-card";
import { Podium } from "@/components/sports/podium";
import { RoundTable } from "@/components/sports/round-table";
import { RoundTables } from "@/components/sports/tables";
import { Scoreboard } from "@/components/sports/scoreboard";
import { StandingsTable } from "@/components/sports/standings-table";
import {
  allMatches,
  liveMatches,
  nextMatches,
  recentMatches,
} from "@/lib/select";
import { formatDay } from "@/lib/time";
import { isDouble } from "@/lib/progress";
import { cn } from "@/lib/utils";
import { getSnapshot, type Snapshot } from "@/server/public";
import type { CompetitionView, MatchView } from "@/server/views";
import { sports, type Sport } from "@/sports";
import { groupTables } from "@/tournament/field";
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

function MatchList({
  title,
  matches,
  timezone,
  wide,
}: {
  title?: string;
  matches: MatchView[];
  timezone: string;
  /** Beside each other instead of below each other. */
  wide: boolean;
}) {
  return (
    <section>
      {title && <h2 className="mb-3 sporty text-2xl text-sport">{title}</h2>}
      <ol
        className={cn(
          "grid gap-3 portrait:grid-cols-1",
          wide && "grid-cols-3 phone:grid-cols-1",
        )}
      >
        {matches.map((match) => (
          <li key={match.id} className="grid">
            <MatchCard match={match} timezone={timezone} context="round" />
          </li>
        ))}
      </ol>
    </section>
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
        <div
          className={cn(
            "grid gap-4",
            cards.length > 1 && "grid-cols-2 phone:grid-cols-1",
          )}
        >
          {cards.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              timezone={timezone}
              context="round"
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** The table of the stage that is played: groups, a ranked round or a bracket. */
function tableScenes(competition: CompetitionView, timezone: string) {
  const { id, name, sport, entries, matches } = competition;
  const scenes: Omit<Scene, "sport">[] = [];
  const knockout = matches.filter((match) => match.stage === "knockout");
  const round = competition.rounds.at(-1);
  if (round?.rows[0]?.group)
    for (const [index, tables] of chunk(groupTables(round), 6).entries())
      scenes.push({
        key: `round:${id}:${index}`,
        title: `${name}: round ${round.round}`,
        content: (
          <RoundTables
            competition={competition}
            tables={tables}
            className={cn(
              tables.length > 4
                ? "grid-cols-3 portrait:grid-cols-2"
                : "grid-cols-2",
              "phone:grid-cols-1",
            )}
          />
        ),
      });
  else if (round) {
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
      title: `${name}: ${round.final ? "final round" : `round ${round.round}`}`,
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
        title: `${name}: ${competition.format === "groups_knockout" ? "groups" : "standings"}`,
        content: (
          <div
            className={cn(
              "mx-auto grid w-full items-start gap-[1.6vw]",
              tables.length > 1
                ? "grid-cols-2 portrait:grid-cols-1 phone:grid-cols-1"
                : "max-w-4xl",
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
  else if (isDouble(knockout))
    for (const only of ["upper", "lower"] as const)
      scenes.push({
        key: `bracket:${id}:${only}`,
        title: `${name}: ${only === "upper" ? "upper bracket" : `${sport === "chess" ? "losers" : "lower"} bracket and final`}`,
        content: (
          <Bracket
            competition={competition}
            timezone={timezone}
            only={only}
            tv
          />
        ),
      });
  else
    scenes.push({
      key: `bracket:${id}`,
      title: `${name}: bracket`,
      content: <Bracket competition={competition} timezone={timezone} tv />,
    });
  return scenes;
}

/** Every screen of one sport. No screen ever mixes two. */
function sportScenes(sport: Sport, { event, competitions }: Snapshot): Scene[] {
  const { timezone, display } = event;
  const mine = competitions.filter((item) => item.sport === sport);
  const matches = allMatches(mine);
  const weight = (match: MatchView) =>
    match.sides.length * 100 +
    (match.stage === "knockout" ? 10 : 0) +
    match.round;
  const shown = (section: (typeof display.sections)[number]) =>
    display.sections.includes(section);
  const live = shown("live")
    ? liveMatches(matches)
        // The table of a ranked round says it all, with everyone in it.
        .filter((match) => match.sides.length || !shown("standings"))
        .toSorted((x, y) => weight(y) - weight(x))
    : [];
  const next = shown("next") ? nextMatches(matches).slice(0, 3) : [];
  const recent = shown("results")
    ? recentMatches(matches)
        .filter((match) => match.sides.length)
        .slice(0, 3)
    : [];

  // What is on, what comes and what has been share one screen.
  const now = () => {
    const lists = [
      { title: "Up next", matches: next, beside: 2 },
      { title: "Latest results", matches: recent, beside: 1 },
    ].filter((list) => list.matches.length);
    if (!live.length && !lists.length) return [];
    const pages = live.length ? chunk(live, 5) : [[]];
    return pages.map((list, index) => ({
      key: `now:${sport}:${index}`,
      title: live.length
        ? "Live now"
        : lists.map((item) => item.title).join(" and "),
      content: (
        <div
          className={cn(
            "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-[2vw] phone:block phone:flex-none phone:space-y-6",
            list.length > 0 &&
              lists.length > 0 &&
              "grid-cols-[1.7fr_1fr] portrait:grid-cols-1 portrait:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]",
          )}
        >
          {list.length > 0 && (
            <Fit max={1.9}>
              <LiveScene matches={list} timezone={timezone} />
            </Fit>
          )}
          {lists.length > 0 && (
            <Fit>
              <div
                className={cn(
                  "grid gap-6",
                  lists.length > 1 &&
                    list.length > 0 &&
                    "portrait:grid-cols-2 phone:grid-cols-1",
                )}
              >
                {lists.map((item) => (
                  <MatchList
                    key={item.title}
                    // The screen has this title already.
                    title={
                      list.length || lists.length > 1 ? item.title : undefined
                    }
                    // Beside a live match there is room for less.
                    matches={item.matches.slice(
                      0,
                      list.length ? item.beside : 3,
                    )}
                    timezone={timezone}
                    wide={!list.length}
                  />
                ))}
              </div>
            </Fit>
          )}
        </div>
      ),
    }));
  };
  const winners = () =>
    mine
      .filter((item) => item.status === "completed")
      .map((item) => ({
        key: `winner:${item.id}`,
        title: `${item.name}: champion`,
        content: (
          <div className="grid min-h-0 flex-1 grid-cols-[1fr_1.7fr] grid-rows-[minmax(0,1fr)] gap-[2vw] portrait:grid-cols-1 portrait:grid-rows-[1fr_1.4fr] phone:block phone:flex-none">
            <SportObject sport={sport} className="phone:hidden" />
            <Fit>
              <Podium competition={item} />
            </Fit>
          </div>
        ),
      }));
  const tables = () =>
    mine
      .filter((item) => item.matches.length && item.status !== "completed")
      .flatMap((item) => tableScenes(item, timezone))
      .map((scene) => ({ ...scene, content: <Fit>{scene.content}</Fit> }));

  let started = false;
  return display.sections
    .flatMap((section) => {
      if (section === "standings") return tables();
      if (section === "winners") return winners();
      if (started) return [];
      started = true;
      return now();
    })
    .map((scene) => ({ ...scene, sport }));
}

export default async function DisplayPage({
  searchParams,
}: PageProps<"/display">) {
  const snapshot = await getSnapshot();
  const query = await searchParams;
  // /display?sport=chess keeps a screen on one sport.
  const only = snapshot?.event.sports.find((item) => item === query.sport);
  const scenes = snapshot
    ? (only ? [only] : snapshot.event.sports).flatMap((sport) =>
        sportScenes(sport, snapshot),
      )
    : [];
  const live = liveMatches(allMatches(snapshot?.competitions ?? []));
  return (
    <main>
      {snapshot && scenes.length > 0 ? (
        <Rotator
          // Another choice of screens starts from the first one.
          key={only ?? "all"}
          scenes={scenes}
          sports={snapshot.event.sports.map((sport) => ({
            sport,
            name: sports[sport].name,
            live: live.filter((match) => match.sport === sport).length,
          }))}
          only={only}
          seconds={snapshot.event.display.seconds}
          timezone={snapshot.event.timezone}
          message={snapshot.event.display.message || snapshot.event.title}
          brand={<Brand />}
        />
      ) : (
        <div
          data-tv
          data-page-sport={only}
          className="grid h-dvh grid-cols-[3fr_2fr] items-center gap-8 px-[5vw] patterned portrait:grid-cols-1"
        >
          <div>
            <Brand />
            <h1 className="mt-10 sporty text-display">
              {only
                ? sports[only].name
                : (snapshot?.event.title ?? "Kite Championship")}
            </h1>
            <p className="mt-6 text-2xl text-muted-foreground">
              {snapshot
                ? formatDay(snapshot.event.date)
                : "The next championship will be announced here."}
            </p>
          </div>
          {only ? (
            <SportObject
              sport={only}
              className="h-[70vh] w-full portrait:h-[40vh]"
            />
          ) : (
            <Kite className="h-[70vh] w-full portrait:h-[40vh]" />
          )}
        </div>
      )}
      <LiveRefresh revision={snapshot?.revision ?? "none"} />
    </main>
  );
}
