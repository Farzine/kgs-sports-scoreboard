import { Info, Trophy, Users } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SportObject } from "@/components/brand/live-object";
import { PageMotion } from "@/components/site/page-motion";
import { Empty } from "@/components/site/section";
import { Bracket } from "@/components/sports/bracket";
import { MatchGrid } from "@/components/sports/match-card";
import { Podium } from "@/components/sports/podium";
import { Scoreboard } from "@/components/sports/scoreboard";
import { StepPath } from "@/components/sports/step-path";
import { Standings } from "@/components/sports/tables";
import { LiveBadge } from "@/components/ui/badge";
import { QuickLink } from "@/components/ui/quick-link";
import { LinkTabs } from "@/components/ui/tabs";
import { steps } from "@/lib/progress";
import { bySchedule, liveMatches, recentMatches } from "@/lib/select";
import { plural } from "@/lib/utils";
import { getSnapshot } from "@/server/public";
import type { CompetitionView, MatchView } from "@/server/views";
import { formatName, sports, SPORTS, type Sport } from "@/sports";

type Props = PageProps<"/sports/[sport]">;

const isSport = (value: string): value is Sport =>
  (SPORTS as readonly string[]).includes(value);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { sport } = await params;
  return isSport(sport) ? { title: sports[sport].name } : {};
}

/** Tables for groups and rounds, a bracket for the knockout, and the matches. */
function views({ matches, tables, rounds, format }: CompetitionView) {
  const groups = format === "groups_knockout";
  const bracket = matches.some((match) => match.stage === "knockout");
  const list = [
    ...(rounds.length ? [{ key: "standings", name: "Ranking" }] : []),
    ...(tables.length
      ? [{ key: "standings", name: groups ? "Groups" : "Standings" }]
      : []),
    ...(bracket ? [{ key: "bracket", name: "Bracket" }] : []),
    { key: "matches", name: "Matches" },
  ];
  // A visitor starts at the stage that is being played.
  const grouping = matches.some(
    (match) => match.stage === "group" && match.status !== "completed",
  );
  const first = groups && !grouping ? "bracket" : list[0]!.key;
  return { list, first };
}

export default async function SportPage({ params, searchParams }: Props) {
  const { sport } = await params;
  const snapshot = await getSnapshot();
  if (!isSport(sport) || !snapshot?.event.sports.includes(sport)) notFound();
  const query = await searchParams;
  const mine = snapshot.competitions.filter((item) => item.sport === sport);
  const competition =
    mine.find((item) => item.slug === query.competition) ??
    mine.find((item) => item.status === "live") ??
    mine[0];
  const { timezone } = snapshot.event;
  const link = (slug: string, key?: string) =>
    `/sports/${sport}?competition=${slug}${key ? `&view=${key}` : ""}`;

  const playing = liveMatches(mine.flatMap((item) => item.matches)).length;

  return (
    <PageMotion>
      <div data-sport={sport} data-page-sport={sport}>
        <section className="relative isolate overflow-clip border-b border-border bg-card">
          <span aria-hidden className="absolute inset-0 -z-10 patterned" />
          <div className="page grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-6 py-6 sm:grid-cols-[minmax(0,1fr)_9rem] md:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:py-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
            <div className="space-y-3 md:self-end">
              {playing > 0 && (
                <LiveBadge className="text-base">{playing} live</LiveBadge>
              )}
              <h1 className="animate-rise sporty text-display break-words">
                {sports[sport].name}
              </h1>
            </div>
            <SportObject
              sport={sport}
              className="aspect-square w-full md:row-span-2 md:aspect-auto md:h-72 xl:h-80"
            />
            <div className="col-span-2 mt-4 space-y-4 md:col-span-1 md:self-start">
              {mine.length > 1 && (
                <nav aria-label="Competitions">
                  <ul className="flex flex-wrap gap-2">
                    {mine.map((item) => (
                      <li key={item.id}>
                        <QuickLink
                          href={link(item.slug)}
                          aria-current={
                            item === competition ? "page" : undefined
                          }
                          className="flex h-11 items-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold transition-colors hover:border-sport aria-[current]:border-sport aria-[current]:bg-sport aria-[current]:text-primary-foreground"
                        >
                          {item.status === "completed" && (
                            <Trophy className="size-4" aria-label="Finished" />
                          )}
                          {item.name}
                        </QuickLink>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}
              {competition && (
                <>
                  <p className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                    <span className="flex items-center gap-2">
                      <Users className="size-4.5 text-sport" aria-hidden />
                      {plural(
                        competition.entries.length,
                        competition.entryKind === "solo"
                          ? sports[sport].entryNoun
                          : competition.entryKind,
                      )}
                    </span>
                    <span className="flex items-center gap-2">
                      <Trophy className="size-4.5 text-sport" aria-hidden />
                      {formatName(competition.format, competition.structure)}
                    </span>
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Info className="size-4.5 shrink-0" aria-hidden />
                      {competition.rulesText}
                    </span>
                  </p>
                  {competition.matches.length > 0 && (
                    <StepPath
                      steps={steps(competition)}
                      finished={competition.status === "completed"}
                    />
                  )}
                </>
              )}
            </div>
          </div>
        </section>
        <div className="page mt-8">
          {competition ? (
            <Competition
              competition={competition}
              timezone={timezone}
              wanted={query.view}
              link={(key) => link(competition.slug, key)}
            />
          ) : (
            <Empty>Players and matches will appear here soon.</Empty>
          )}
        </div>
      </div>
    </PageMotion>
  );
}

function Competition({
  competition,
  timezone,
  wanted,
  link,
}: {
  competition: CompetitionView;
  timezone: string;
  wanted: string | string[] | undefined;
  link: (key: string) => string;
}) {
  const { matches, status, entries, description } = competition;
  if (!matches.length)
    return (
      <>
        <Empty>
          {entries.length
            ? "These players are in. The draw comes next."
            : "Players will appear here when they are registered."}
        </Empty>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="rounded-lg border border-border bg-card px-4 py-3 font-medium"
            >
              {entry.name}
            </li>
          ))}
        </ul>
      </>
    );

  const { list, first } = views(competition);
  const view = list.find((tab) => tab.key === wanted)?.key ?? first;
  // Ranked rounds are watched in their table, everything else as matches.
  const live = liveMatches(matches).filter((match) => match.sides.length);
  const [star, ...rest] = live;
  return (
    <div className="space-y-10">
      {description && <p className="max-w-prose">{description}</p>}
      {status === "completed" && <Podium competition={competition} />}
      {star && (
        <section aria-label="Live now" className="grid gap-3">
          <Scoreboard match={star} timezone={timezone} linked />
          {rest.length > 0 && (
            <MatchGrid matches={rest} timezone={timezone} context="round" />
          )}
        </section>
      )}
      <div>
        <LinkTabs
          label={`${competition.name} views`}
          current={view}
          tabs={list.map((tab) => ({ ...tab, href: link(tab.key) }))}
        />
        <div className="pt-7">
          {view === "standings" && <Standings competition={competition} />}
          {view === "bracket" && (
            <Bracket competition={competition} timezone={timezone} />
          )}
          {view === "matches" && (
            <Matches matches={matches} timezone={timezone} />
          )}
        </div>
      </div>
    </div>
  );
}

function Matches({
  matches,
  timezone,
}: {
  matches: MatchView[];
  timezone: string;
}) {
  const parts = [
    { name: "Live now", list: liveMatches(matches) },
    {
      name: "Up next",
      list: bySchedule(matches).filter((match) => match.status === "scheduled"),
    },
    { name: "Results", list: recentMatches(matches) },
  ];
  return (
    <div className="space-y-12">
      {parts.map(
        ({ name, list }) =>
          list.length > 0 && (
            <section key={name}>
              <h2 className="mb-4 sporty text-heading">{name}</h2>
              <MatchGrid matches={list} timezone={timezone} context="round" />
            </section>
          ),
      )}
    </div>
  );
}
