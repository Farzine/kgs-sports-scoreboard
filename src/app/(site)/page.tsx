import Link from "next/link";
import { Emblem } from "@/components/brand/emblem";
import { Kite } from "@/components/brand/kite";
import { Empty, Section } from "@/components/site/section";
import { ChampionBanner } from "@/components/sports/champion-banner";
import { EventBoard } from "@/components/sports/event-board";
import { MatchGrid } from "@/components/sports/match-card";
import { Scoreboard } from "@/components/sports/scoreboard";
import { Button } from "@/components/ui/button";
import { highlights } from "@/lib/highlights";
import {
  allMatches,
  liveMatches,
  nextMatches,
  recentMatches,
} from "@/lib/select";
import { formatDay } from "@/lib/time";
import { cn } from "@/lib/utils";
import { getSnapshot } from "@/server/public";
import type { MatchView } from "@/server/views";

const weight = (match: MatchView) =>
  (match.stage === "knockout" ? 10 : 0) + match.round;

export default async function Home() {
  const snapshot = await getSnapshot();
  if (!snapshot)
    return (
      <div className="page grid items-center gap-10 py-20 md:grid-cols-2">
        <div>
          <h1 className="text-title">Kite Championship</h1>
          <p className="mt-4 text-lg text-muted-foreground">
            The next championship has not been announced yet. Its date, sports
            and players will appear here.
          </p>
        </div>
        <Kite className="mx-auto aspect-[22/26] w-full max-w-96" />
      </div>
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

  return (
    <>
      <section className="relative page overflow-x-clip">
        <div
          className={cn(
            "relative z-10 max-w-4xl pt-10 lg:pt-16",
            "pb-6 lg:pb-16",
          )}
        >
          <h1 className="text-display md:max-w-[62%]">{event.title}</h1>
          <p className="mt-6 max-w-xl text-lg">
            {formatDay(event.date)}
            {event.venue && (
              <span className="block text-muted-foreground">{event.venue}</span>
            )}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {event.status === "live" ? (
              <Button asChild size="lg">
                <Link href={live.length ? "#live" : "/schedule"}>
                  {live.length ? "Watch live scores" : "See what is next"}
                </Link>
              </Button>
            ) : (
              <Button asChild size="lg">
                <Link
                  href={
                    event.status === "completed" && leaderboard
                      ? "/leaderboard"
                      : "/schedule"
                  }
                >
                  {event.status === "completed" && leaderboard
                    ? "See the champions"
                    : "See the schedule"}
                </Link>
              </Button>
            )}
            {event.status === "live" && (
              <Button asChild size="lg" variant="secondary">
                <Link href="/schedule">Full schedule</Link>
              </Button>
            )}
          </div>
        </div>
        <Kite className="pointer-events-none absolute -top-6 -right-6 h-56 w-48 opacity-30 md:pointer-events-auto md:top-2 md:right-0 md:h-[24rem] md:w-[20rem] md:opacity-100 lg:h-[31rem] lg:w-[26rem] xl:right-4 xl:h-[35rem] xl:w-[30rem]" />
      </section>

      {live.length > 0 && (
        <Section
          id="live"
          title="Live now"
          className="mt-8 scroll-mt-24 lg:mt-4"
        >
          <div className="grid gap-3">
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
                className="flex items-center gap-4 bg-card p-5 outline-1 outline-border"
              >
                <Emblem sport={item.sport} className="size-14" />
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
    </>
  );
}
