import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageMotion } from "@/components/site/page-motion";
import { Empty } from "@/components/site/section";
import { ChampionBanner } from "@/components/sports/champion-banner";
import { EventBoard } from "@/components/sports/event-board";
import { Leaderboard, PointsKey } from "@/components/sports/leaderboard";
import { getSnapshot } from "@/server/public";

export const metadata: Metadata = { title: "Champions" };

export default async function LeaderboardPage() {
  const snapshot = await getSnapshot();
  if (!snapshot?.leaderboard) notFound();
  const { competitions, leaderboard, points, event } = snapshot;
  const finished = competitions.filter(
    (item) => item.status === "completed",
  ).length;
  return (
    <PageMotion>
      <div className="page space-y-14 pt-8 lg:pt-12">
        <div>
          <h1 className="mb-6 sporty text-title">Champions</h1>
          <ChampionBanner
            rows={leaderboard}
            finished={finished}
            total={competitions.length}
          />
        </div>
        {competitions.length > 0 && (
          <section>
            <h2 className="mb-5 sporty text-heading">Champion of each event</h2>
            <EventBoard competitions={competitions} timezone={event.timezone} />
          </section>
        )}
        <section>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <h2 className="sporty text-heading">Overall ranking</h2>
            <PointsKey points={points} />
          </div>
          {leaderboard.length ? (
            <Leaderboard rows={leaderboard} />
          ) : (
            <Empty>The first points come with the first champion.</Empty>
          )}
        </section>
      </div>
    </PageMotion>
  );
}
