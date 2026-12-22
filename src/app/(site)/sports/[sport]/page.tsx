import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Emblem } from "@/components/brand/emblem";
import { Empty } from "@/components/site/section";
import { Bracket } from "@/components/sports/bracket";
import { MatchGrid } from "@/components/sports/match-card";
import { Podium } from "@/components/sports/podium";
import { Scoreboard } from "@/components/sports/scoreboard";
import { Rounds, Standings } from "@/components/sports/tables";
import { LinkTabs } from "@/components/ui/tabs";
import { COMPETITION_STATUS_LABELS } from "@/lib/constants";
import {
  bySchedule,
  liveMatches,
  nextMatches,
  recentMatches,
} from "@/lib/select";
import { plural } from "@/lib/utils";
import { getSnapshot } from "@/server/public";
import type { CompetitionView, MatchView } from "@/server/views";
import { FORMAT_LABELS, sports, SPORTS, type Sport } from "@/sports";

type Props = PageProps<"/sports/[sport]">;

const isSport = (value: string): value is Sport =>
  (SPORTS as readonly string[]).includes(value);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { sport } = await params;
  return isSport(sport) ? { title: sports[sport].name } : {};
}

/** Only the views that have something to show for this format. */
function views(competition: CompetitionView) {
  const live = liveMatches(competition.matches).length;
  const has = (stage: MatchView["stage"]) =>
    competition.matches.some((match) => match.stage === stage);
  return [
    { key: "overview", name: "Overview" },
    ...(live ? [{ key: "live", name: `Live (${live})` }] : []),
    ...(competition.tables.length || competition.rounds.length
      ? [
          {
            key: "standings",
            name: competition.rounds.length ? "Rankings" : "Standings",
          },
        ]
      : []),
    ...(has("knockout") ? [{ key: "bracket", name: "Bracket" }] : []),
    { key: "schedule", name: "Schedule" },
    { key: "results", name: "Results" },
  ];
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

  const header = (
    <div className="page flex items-center gap-4 pt-8 sm:gap-6 lg:pt-12">
      <Emblem sport={sport} className="size-16 sm:size-24 lg:size-28" />
      <div className="min-w-0">
        <h1 className="text-title">{sports[sport].name}</h1>
        {competition && (
          <p className="mt-2 text-balance text-muted-foreground">
            {FORMAT_LABELS[competition.format]} with{" "}
            {plural(
              competition.entries.length,
              competition.entryKind === "solo"
                ? sports[sport].entryNoun
                : competition.entryKind,
            )}
            . {competition.rulesText}.
          </p>
        )}
      </div>
    </div>
  );
  if (!competition)
    return (
      <div data-sport={sport}>
        {header}
        <div className="page mt-10">
          <Empty>
            The {sports[sport].name} draw has not been published yet. Players
            and matches will appear here.
          </Empty>
        </div>
      </div>
    );

  const tabs = views(competition);
  const view = tabs.find((tab) => tab.key === query.view)?.key ?? "overview";
  const link = (slug: string, key?: string) =>
    `/sports/${sport}?competition=${slug}${key && key !== "overview" ? `&view=${key}` : ""}`;

  return (
    <div data-sport={sport}>
      {header}
      {mine.length > 1 && (
        <nav aria-label="Competitions" className="page mt-6">
          <ul className="flex flex-wrap gap-2">
            {mine.map((item) => (
              <li key={item.id}>
                <Link
                  href={link(item.slug)}
                  aria-current={item === competition ? "page" : undefined}
                  className="flex h-11 items-center gap-2 rounded-md border border-input px-4 text-sm font-semibold hover:bg-secondary aria-[current]:border-sport aria-[current]:bg-secondary"
                >
                  {item.name}
                  <span className="font-normal text-muted-foreground">
                    {COMPETITION_STATUS_LABELS[item.status]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className="page mt-6">
        <LinkTabs
          label={`${competition.name} views`}
          current={view}
          tabs={tabs.map((tab) => ({
            ...tab,
            href: link(competition.slug, tab.key),
          }))}
        />
        <div className="pt-8">
          <View view={view} competition={competition} timezone={timezone} />
        </div>
      </div>
    </div>
  );
}

function View({
  view,
  competition,
  timezone,
}: {
  view: string;
  competition: CompetitionView;
  timezone: string;
}) {
  const { matches } = competition;
  switch (view) {
    case "live":
      return (
        <Matches list={liveMatches(matches)} timezone={timezone}>
          No match is being played right now.
        </Matches>
      );
    case "standings":
      return <Standings competition={competition} />;
    case "bracket":
      return <Bracket competition={competition} timezone={timezone} />;
    case "schedule":
      return (
        <Matches
          list={bySchedule(matches).filter(
            (match) => match.status !== "completed",
          )}
          timezone={timezone}
        >
          {competition.status === "completed"
            ? "Every match has been played."
            : "Matches appear here once the draw is made."}
        </Matches>
      );
    case "results":
      return (
        <Matches list={recentMatches(matches)} timezone={timezone}>
          No results yet.
        </Matches>
      );
    default:
      return <Overview competition={competition} timezone={timezone} />;
  }
}

function Matches({
  list,
  timezone,
  children,
}: {
  list: MatchView[];
  timezone: string;
  children: string;
}) {
  return list.length ? (
    <MatchGrid matches={list} timezone={timezone} context="round" />
  ) : (
    <Empty>{children}</Empty>
  );
}

function Overview({
  competition,
  timezone,
}: {
  competition: CompetitionView;
  timezone: string;
}) {
  const { matches, status } = competition;
  const live = liveMatches(matches);
  const next = nextMatches(matches).slice(0, 3);
  const recent = recentMatches(matches).slice(0, 6);
  const [star] = live.filter((match) => match.sides.length);
  const round = competition.rounds.at(-1);
  const title = "mb-4 text-heading";
  if (!matches.length)
    return (
      <>
        <Empty>
          {competition.entries.length
            ? "The draw has not been made yet. These players are in."
            : "Players will appear here when they are registered."}
        </Empty>
        <ul className="mt-6 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {competition.entries.map((entry) => (
            <li key={entry.id} className="border-b border-border py-3">
              {entry.name}
            </li>
          ))}
        </ul>
      </>
    );
  return (
    <div className="space-y-14">
      {competition.description && (
        <p className="max-w-prose">{competition.description}</p>
      )}
      {status === "completed" && <Podium competition={competition} />}
      {star && <Scoreboard match={star} timezone={timezone} linked />}
      {live.length > (star ? 1 : 0) && !round && (
        <section>
          <h2 className={title}>{star ? "Also live" : "Live now"}</h2>
          <MatchGrid
            matches={live.filter((match) => match !== star)}
            timezone={timezone}
            context="round"
          />
        </section>
      )}
      {round && status !== "completed" && (
        <div className="grid items-start gap-10 lg:grid-cols-[3fr_2fr]">
          <Rounds competition={competition} only={round.round} />
          {round.round > 1 && (
            <Rounds competition={competition} only={round.round - 1} />
          )}
        </div>
      )}
      {next.length > 0 && !round && (
        <section>
          <h2 className={title}>Up next</h2>
          <MatchGrid matches={next} timezone={timezone} context="round" />
        </section>
      )}
      {recent.length > 0 && !round && (
        <section>
          <h2 className={title}>Latest results</h2>
          <MatchGrid matches={recent} timezone={timezone} context="round" />
        </section>
      )}
    </div>
  );
}
