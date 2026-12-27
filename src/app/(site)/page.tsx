import { CalendarDays, MapPin } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Kite } from "@/components/brand/kite";
import { PageMotion } from "@/components/site/page-motion";
import { Empty, Section } from "@/components/site/section";
import { EventBoard } from "@/components/sports/event-board";
import { MatchGrid } from "@/components/sports/match-card";
import { Scoreboard } from "@/components/sports/scoreboard";
import { SportTile } from "@/components/sports/sport-tile";
import { LiveBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { bySport, sports } from "@/sports";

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

  const { event, competitions } = snapshot;
  const matches = allMatches(competitions);
  const live = liveMatches(matches);
  // The most important sport gets the big board, with its match closest to a final.
  const star = live
    .filter((match) => match.sides.length)
    .toSorted((x, y) => bySport(x, y) || weight(y) - weight(x))[0];
  const next = nextMatches(matches).slice(0, 3);
  const recent = recentMatches(matches).slice(0, 3);
  const finished = competitions.filter(
    (item) => item.status === "completed",
  ).length;
  const { timezone } = event;

  const main =
    event.status === "live"
      ? live.length
        ? { href: "#live", label: "Watch live" }
        : { href: "/schedule", label: "See what is next" }
      : event.status === "completed"
        ? { href: "/champions", label: "See the champions" }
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
          link={
            finished
              ? { href: "/champions", label: "All champions" }
              : undefined
          }
        >
          <EventBoard competitions={competitions} timezone={timezone} />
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
        <div className="relative">
          {/* The hill stands on what comes below, or on the end of the band. */}
          <Kite className="absolute! top-2 right-0 -z-10 aspect-9/10 h-52 md:top-auto md:-right-5 md:-bottom-14 md:z-0 md:h-[25rem] lg:-right-8 lg:-bottom-16 lg:h-[32rem] xl:-right-14 xl:h-[39rem]" />
          <div className="pointer-events-none relative z-10 pt-44 md:min-h-[24rem] md:pt-14 lg:min-h-[29rem] lg:pt-20 xl:min-h-[34rem] xl:pt-24">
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
        </div>
        {below && <div className="relative z-10 mt-8 lg:mt-10">{below}</div>}
      </div>
    </section>
  );
}
