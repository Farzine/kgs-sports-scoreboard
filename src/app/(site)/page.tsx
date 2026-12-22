import { CalendarDays, MapPin } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Emblem } from "@/components/brand/emblem";
import { Kite } from "@/components/brand/kite";
import { PageMotion } from "@/components/site/page-motion";
import { Empty, Section } from "@/components/site/section";
import { ChampionBanner } from "@/components/sports/champion-banner";
import { EventBoard } from "@/components/sports/event-board";
import { MatchGrid } from "@/components/sports/match-card";
import { Scoreboard } from "@/components/sports/scoreboard";
import { SportTile } from "@/components/sports/sport-tile";
import { LiveBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { highlights } from "@/lib/highlights";
import {
  allMatches,
  liveMatches,
  nextMatches,
  recentMatches,
} from "@/lib/select";
import { formatDay } from "@/lib/time";
import { cn, plural } from "@/lib/utils";
import { getSnapshot } from "@/server/public";
import type { MatchView } from "@/server/views";
import { sports } from "@/sports";

const weight = (match: MatchView) =>
  (match.stage === "knockout" ? 10 : 0) + match.round;

export default async function Home() {
  const snapshot = await getSnapshot();
  if (!snapshot)
    return (
      <PageMotion>
        <Hero title="Kite Championship">
          <p className="mt-5 max-w-md text-lg text-muted-foreground">
            The next championship has not been announced yet. Its date, sports
            and players will appear here.
          </p>
        </Hero>
      </PageMotion>
    );

  const { event, competitions, leaderboard } = snapshot;
  const matches = allMatches(competitions);
  const live = liveMatches(matches);
  // The match closest to a final gets the big board.
  const star = live
    .filter((match) => match.sides.length)
    .toSorted((x, y) => weight(y) - weight(x))[0];
  const next = nextMatches(matches).slice(0, 3);
  const recent = recentMatches(matches).slice(0, 3);
  const best = highlights(competitions);
  const finished = competitions.filter(
    (item) => item.status === "completed",
  ).length;
  const { timezone } = event;

  const main =
    event.status === "live"
      ? live.length
        ? { href: "#live", label: "Watch live" }
        : { href: "/schedule", label: "See what is next" }
      : event.status === "completed" && leaderboard
        ? { href: "/leaderboard", label: "See the champions" }
        : { href: "/schedule", label: "See the schedule" };

  return (
    <PageMotion>
      <Hero
        title={event.title}
        below={
          <ul
            aria-label="Sports"
            className="-mx-4 flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto px-4 pt-2 pb-2 md:mx-0 md:grid md:auto-cols-fr md:grid-flow-col md:overflow-visible md:px-0"
          >
            {event.sports.map((sport, index) => {
              const mine = competitions.filter((item) => item.sport === sport);
              const done = mine.filter((item) => item.status === "completed");
              return (
                <li
                  key={sport}
                  className="w-[44%] max-w-56 shrink-0 animate-rise snap-start sm:w-[30%] md:w-auto md:max-w-none"
                  style={{ animationDelay: `${0.25 + index * 0.07}s` }}
                >
                  <SportTile
                    sport={sport}
                    name={sports[sport].name}
                    live={live.filter((match) => match.sport === sport).length}
                    note={
                      mine.length && done.length === mine.length
                        ? "Champion decided"
                        : plural(mine.length, "event")
                    }
                    className="xl:h-48"
                  />
                </li>
              );
            })}
          </ul>
        }
      >
        <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-lg font-medium lg:mt-7">
          <li className="flex items-center gap-2">
            <CalendarDays className="size-5 text-primary" aria-hidden />
            {formatDay(event.date)}
          </li>
          {event.venue && (
            <li className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="size-5 text-primary" aria-hidden />
              {event.venue}
            </li>
          )}
        </ul>
        <div className="mt-7 flex flex-wrap items-center gap-3 lg:mt-9">
          <Button asChild size="lg" variant="hero">
            <Link href={main.href}>{main.label}</Link>
          </Button>
          {event.status === "live" && (
            <Button asChild size="lg" variant="ghost">
              <Link href="/schedule">Full schedule</Link>
            </Button>
          )}
        </div>
      </Hero>

      {live.length > 0 && (
        <Section
          id="live"
          title="Live now"
          aside={
            <LiveBadge className="text-base">{live.length} live</LiveBadge>
          }
          className="mt-12 scroll-mt-24 lg:mt-14"
        >
          <div className="grid gap-3 lg:gap-4">
            {star && <Scoreboard match={star} timezone={timezone} linked />}
            <MatchGrid
              matches={live.filter((match) => match !== star)}
              timezone={timezone}
            />
          </div>
        </Section>
      )}

      {competitions.length > 0 && (
        <Section
          title={
            finished === competitions.length ? "Champions" : "Who is winning"
          }
        >
          <EventBoard competitions={competitions} timezone={timezone} />
        </Section>
      )}

      {leaderboard && leaderboard.length > 0 && (
        <Section
          title="Overall ranking"
          link={{ href: "/leaderboard", label: "Full ranking" }}
        >
          <ChampionBanner
            rows={leaderboard}
            finished={finished}
            total={competitions.length}
          />
        </Section>
      )}

      {event.status !== "completed" && (
        <Section
          title="Up next"
          link={{ href: "/schedule", label: "Full schedule" }}
        >
          {next.length ? (
            <MatchGrid matches={next} timezone={timezone} short />
          ) : (
            <Empty>
              {matches.length
                ? "No match is waiting. The next ones appear when the current round is final."
                : "Matches appear here once the draw is made."}
            </Empty>
          )}
        </Section>
      )}

      {recent.length > 0 && (
        <Section title="Latest results">
          <MatchGrid matches={recent} timezone={timezone} short />
        </Section>
      )}

      {best.length > 0 && (
        <Section title="Best of the day">
          <ul className="grid overflow-hidden rounded-lg border border-border sm:grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
            {best.map((item) => (
              <li
                key={item.sport}
                data-sport={item.sport}
                className="group striped flex items-center gap-4 bg-card p-5 outline-1 outline-border"
              >
                <Emblem
                  sport={item.sport}
                  className="size-14 transition-transform duration-300 group-hover:scale-115 group-hover:-rotate-6"
                />
                <span className="min-w-0">
                  <span className="block score text-4xl text-sport">
                    {item.value}
                  </span>
                  <span className="mt-2 block leading-tight font-semibold">
                    {item.name}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {item.label}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </PageMotion>
  );
}

/** Streaks of speed: how high, how long, how fast and how late. */
const STREAKS = [
  ["14%", "18rem", 6, 0],
  ["31%", "9rem", 4.5, -2],
  ["47%", "24rem", 8, -5],
  ["66%", "13rem", 5.5, -1],
  ["82%", "20rem", 7, -3.5],
] as const;

/** The first thing anyone sees: the event, its kite and what to do. */
function Hero({
  title,
  below,
  children,
}: {
  title: string;
  below?: ReactNode;
  children: ReactNode;
}) {
  const words = title.split(/\s+/);
  return (
    <section className="relative isolate overflow-clip patterned">
      <div aria-hidden className="absolute inset-0 -z-10 max-md:hidden">
        {STREAKS.map(([top, width, seconds, delay]) => (
          <span
            key={top}
            className="absolute right-0 h-px animate-rush bg-linear-to-l from-transparent via-primary/45 to-transparent"
            style={{
              top,
              width,
              animationDuration: `${seconds}s`,
              animationDelay: `${delay}s`,
            }}
          />
        ))}
      </div>
      <div className="relative page pb-8 lg:pb-12">
        <Kite className="absolute! top-3 right-2 -z-10 h-56 w-44 md:top-0 md:right-0 md:z-0 md:h-[27rem] md:w-[20rem] lg:h-[36rem] lg:w-[31rem] xl:right-2 xl:h-[40rem] xl:w-[36rem]" />
        <div className="pointer-events-none relative z-10 pt-36 md:pt-16 lg:min-h-[27rem] lg:pt-20 xl:min-h-[30rem] xl:pt-24">
          <h1 className="max-w-[8.5em] sporty text-display break-words">
            {words.map((word, index) => (
              <span
                key={index}
                className={cn(
                  "mr-[0.22em] inline-block animate-rise",
                  // The year stands out when the title has one.
                  /^\d{4}$/.test(word) && "text-primary",
                )}
                style={{ animationDelay: `${index * 0.08}s` }}
              >
                {word}
              </span>
            ))}
          </h1>
          <div className="pointer-events-auto w-fit max-w-full md:max-w-[60%]">
            {children}
          </div>
        </div>
        {below && <div className="relative z-10 mt-8 lg:mt-10">{below}</div>}
      </div>
    </section>
  );
}
