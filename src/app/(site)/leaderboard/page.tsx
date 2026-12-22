import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Empty } from "@/components/site/section";
import { Leaderboard } from "@/components/sports/leaderboard";
import { Podium } from "@/components/sports/podium";
import { sportPath } from "@/lib/select";
import { plural } from "@/lib/utils";
import { getSnapshot } from "@/server/public";

export const metadata: Metadata = { title: "Championship" };

export default async function LeaderboardPage() {
  const snapshot = await getSnapshot();
  if (!snapshot?.leaderboard) notFound();
  const { competitions, leaderboard, points, event } = snapshot;
  const finished = competitions.filter((item) => item.status === "completed");
  const open = competitions.length - finished.length;
  return (
    <div className="page pt-8 lg:pt-12">
      <h1 className="text-title">Championship</h1>
      <p className="mt-3 max-w-prose text-muted-foreground">
        {plural(points.first, "point")} for a win, {points.second} for second
        place, {points.third} for third
        {points.participation > 0 &&
          `, and ${points.participation} for taking part`}
        .{" "}
        {open > 0 && event.status !== "completed"
          ? `${plural(open, "competition")} still to finish.`
          : "All results are final."}
      </p>
      <div className="mt-8">
        {leaderboard.length ? (
          <Leaderboard rows={leaderboard} />
        ) : (
          <Empty>Points are awarded when the first competition is final.</Empty>
        )}
      </div>
      {finished.length > 0 && (
        <section className="mt-20">
          <h2 className="text-heading">Winners</h2>
          <ul className="mt-8 grid gap-x-12 gap-y-16 lg:grid-cols-2">
            {finished.map((competition) => (
              <li key={competition.id}>
                <h3 className="mb-6 text-center text-lg">
                  <Link
                    href={sportPath(competition)}
                    className="underline-offset-4 hover:underline"
                  >
                    {competition.name}
                  </Link>
                </h3>
                <Podium competition={competition} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
