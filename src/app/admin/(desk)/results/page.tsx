import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/admin/page-title";
import { ConfirmButton, TieDesk } from "@/components/admin/results-desk";
import { Emblem } from "@/components/brand/emblem";
import { Empty } from "@/components/site/section";
import { MatchGrid } from "@/components/sports/match-card";
import { Podium } from "@/components/sports/podium";
import { Standings } from "@/components/sports/tables";
import { Badge } from "@/components/ui/badge";
import { COMPETITION_STATUS_LABELS } from "@/lib/constants";
import { isBye, recentMatches } from "@/lib/select";
import { plural } from "@/lib/utils";
import type { CompetitionView } from "@/server/views";
import { getDesk } from "@/server/workspace";

export const metadata: Metadata = { title: "Results" };

export default async function ResultsPage() {
  const { event, competitions, canManage } = await getDesk();
  // What needs the organiser comes first, what is finished comes last.
  const weight = (item: CompetitionView) =>
    item.status === "completed" ? 2 : item.decided || item.ties.length ? 0 : 1;
  const drawn = competitions
    .filter((item) => item.matches.length)
    .toSorted((x, y) => weight(x) - weight(y));
  return (
    <>
      <PageTitle title="Results">
        Settle ties and confirm each competition when it is over. Only confirmed
        results count for the championship.
      </PageTitle>
      {!drawn.length && (
        <Empty>Results appear here once a competition is drawn.</Empty>
      )}
      <div className="space-y-6">
        {drawn.map((item) => {
          const names = Object.fromEntries(
            item.entries.map((entry) => [entry.id, entry.name]),
          );
          const open = item.matches.filter(
            (match) => match.status !== "completed" && match.stage !== "extra",
          ).length;
          const final = recentMatches(item.matches);
          const confirmed = item.status === "completed";
          return (
            <section
              key={item.id}
              id={item.id}
              aria-labelledby={`${item.id}-name`}
              className="min-w-0 scroll-mt-20 rounded-lg border border-border bg-card p-4 sm:p-6"
            >
              <div className="flex flex-wrap items-center gap-4">
                <Emblem sport={item.sport} className="size-10" />
                <div className="min-w-0 flex-1 basis-48">
                  <h2 id={`${item.id}-name`} className="text-xl">
                    {item.name}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {confirmed
                      ? "Confirmed. The championship points are given."
                      : item.decided
                        ? "Everything is played. Check the table, then confirm."
                        : item.ties.length
                          ? `${plural(item.ties.length, "tie")} to settle.`
                          : open
                            ? `${plural(open, "match", "matches")} left before this can be confirmed.`
                            : "Nobody has a valid result in the last round. Correct it, or reopen it and play it again."}
                  </p>
                </div>
                <Badge tone={confirmed ? "good" : "neutral"}>
                  {COMPETITION_STATUS_LABELS[item.status]}
                </Badge>
                {canManage && item.decided && !confirmed && (
                  <ConfirmButton id={item.id} name={item.name} />
                )}
              </div>
              {canManage && item.ties.length > 0 && (
                <div className="mt-5 grid gap-4 lg:grid-cols-2">
                  {item.ties.map((tie) => (
                    <TieDesk
                      key={`${tie.key}:${tie.entryIds.join()}`}
                      competitionId={item.id}
                      tie={tie}
                      names={names}
                    />
                  ))}
                </div>
              )}
              {canManage && item.settled.length > 0 && (
                <details className="mt-4">
                  <summary className="min-h-11 py-2.5 font-semibold">
                    Settled ties ({item.settled.length})
                  </summary>
                  <div className="mt-3 grid gap-4 lg:grid-cols-2">
                    {item.settled.map((tie) => (
                      <TieDesk
                        key={`${tie.key}:${tie.entryIds.join()}`}
                        competitionId={item.id}
                        tie={tie}
                        names={names}
                        settled
                      />
                    ))}
                  </div>
                </details>
              )}
              {confirmed && (
                <div className="mt-8">
                  <Podium competition={item} />
                </div>
              )}
              {(item.tables.length > 0 || item.rounds.length > 0) && (
                <details className="mt-4">
                  <summary className="min-h-11 py-2.5 font-semibold">
                    Tables
                  </summary>
                  <div className="mt-3">
                    <Standings competition={item} />
                  </div>
                </details>
              )}
              {final.length > 0 && (
                <details className="mt-1">
                  <summary className="min-h-11 py-2.5 font-semibold">
                    Final results (
                    {final.filter((match) => !isBye(match)).length})
                  </summary>
                  <div className="mt-3">
                    <MatchGrid
                      matches={final}
                      timezone={event.timezone}
                      context="round"
                      href={(match) => `/admin/matches?show=done&m=${match.id}`}
                    />
                  </div>
                </details>
              )}
              <Link
                href={`/admin/matches?competition=${item.id}`}
                className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
              >
                Open in the score desk
              </Link>
            </section>
          );
        })}
      </div>
    </>
  );
}
