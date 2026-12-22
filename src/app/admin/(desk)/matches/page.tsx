import type { Metadata } from "next";
import Link from "next/link";
import { Filters } from "@/components/admin/filters";
import { PageTitle } from "@/components/admin/page-title";
import { Emblem, KiteMark } from "@/components/brand/emblem";
import { MatchPanel } from "@/components/scoring/match-panel";
import { Empty } from "@/components/site/section";
import { MatchState } from "@/components/sports/match-card";
import { bySchedule, isBye, liveMatches, recentMatches } from "@/lib/select";
import { idSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { matchHistory } from "@/server/audit";
import type { MatchView } from "@/server/views";
import { getDesk } from "@/server/workspace";

export const metadata: Metadata = { title: "Score desk" };

const playable = (match: MatchView) => match.sides.every((side) => side.known);

export default async function MatchesPage({
  searchParams,
}: PageProps<"/admin/matches">) {
  const query = await searchParams;
  const text = (name: string) =>
    typeof query[name] === "string" ? query[name] : "";
  // Both at once. The history is shown only if the match is on this desk.
  const [{ event, competitions, canManage, canScore }, history] =
    await Promise.all([
      getDesk(),
      idSchema.safeParse(text("m")).success ? matchHistory(text("m")) : [],
    ]);
  const [q, show, round] = [
    text("q").toLowerCase(),
    text("show"),
    text("round"),
  ];

  // Someone who scores only certain competitions sees only those.
  const mine = competitions.filter(
    (item) => item.matches.length && (canManage || canScore(item.id)),
  );
  const offered = mine.length ? mine : competitions;
  const chosen = offered.filter(
    (item) => !text("competition") || item.id === text("competition"),
  );
  const all = chosen
    .flatMap((item) => item.matches)
    .filter((match) => !isBye(match));
  const rounds = [...new Set(all.map((match) => match.label))];
  const found = all.filter(
    (match) =>
      (!round || match.label === round) &&
      (!q ||
        [
          match.competition,
          match.label,
          match.venue,
          ...match.sides.map((side) => side.name),
          ...match.field.map((slot) => slot.name),
        ].some((value) => value.toLowerCase().includes(q))),
  );
  const open = bySchedule(found).filter(
    (match) => match.status === "scheduled" && playable(match),
  );
  const groups = (
    [
      ["Live", liveMatches(found), show !== "done"],
      ["To play", open, show !== "done"],
      [
        "Waiting for players",
        bySchedule(found).filter((match) => !playable(match)),
        show === "all",
      ],
      [
        "Finished",
        recentMatches(found),
        show === "done" || show === "all" || q,
      ],
    ] as [string, MatchView[], unknown][]
  ).filter(([, list, visible]) => visible && list.length);

  const selected = competitions
    .flatMap((item) => item.matches.map((match) => ({ item, match })))
    .find(({ match }) => match.id === text("m"));
  const link = (match?: MatchView) => {
    const params = new URLSearchParams();
    for (const key of ["q", "competition", "round", "show"])
      if (text(key)) params.set(key, text(key));
    if (match) params.set("m", match.id);
    return `/admin/matches?${params}`;
  };

  return (
    <>
      <div className={cn(selected && "max-lg:hidden")}>
        <PageTitle title="Score desk">
          Choose a match, enter the score, then make it final. The public site
          follows by itself.
        </PageTitle>
        <Filters
          search="Find a player, round or table"
          clear={["m"]}
          selects={[
            {
              name: "competition",
              label: "Competition",
              all: "All competitions",
              options: offered.map(({ id, name }) => ({
                value: id,
                label: name,
              })),
            },
            {
              name: "round",
              label: "Round",
              all: "All rounds",
              options: rounds.map((label) => ({ value: label, label })),
            },
            {
              name: "show",
              label: "Status",
              all: "Open matches",
              options: [
                { value: "done", label: "Final results" },
                { value: "all", label: "Everything" },
              ],
            },
          ]}
        />
      </div>
      <div
        className={cn(
          "grid items-start gap-6",
          selected &&
            "lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]",
        )}
      >
        <div className={cn("space-y-8", selected && "max-lg:hidden")}>
          {!groups.length && (
            <Empty>
              {all.length
                ? "No match fits these filters."
                : "There are no matches yet. They appear when a competition is drawn."}
            </Empty>
          )}
          {groups.map(([title, list]) => (
            <section key={title}>
              <h2 className="mb-2 text-lg">
                {title}{" "}
                <span className="font-normal text-muted-foreground">
                  {list.length}
                </span>
              </h2>
              <ul className="overflow-hidden rounded-lg border border-border bg-card">
                {list.slice(0, 60).map((match) => (
                  <li
                    key={match.id}
                    className="border-t border-border first:border-t-0"
                  >
                    <Link
                      href={link(match)}
                      scroll={false}
                      aria-current={
                        match === selected?.match ? "true" : undefined
                      }
                      className="grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 hover:bg-secondary aria-[current]:bg-secondary aria-[current]:shadow-[inset_3px_0_var(--primary)]"
                    >
                      <Emblem sport={match.sport} className="size-8" />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">
                          {match.sides.length
                            ? match.sides.map((side, index) => (
                                <span key={index}>
                                  {index > 0 && " v "}
                                  {side.name}
                                  {match.winner === (index ? "b" : "a") && (
                                    <KiteMark className="ml-1.5 inline h-3 text-primary" />
                                  )}
                                </span>
                              ))
                            : match.label}
                        </span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {match.competition}
                          {match.sides.length > 0 &&
                            `, ${match.label.toLowerCase()}`}
                          {match.venue && `, ${match.venue}`}
                        </span>
                      </span>
                      <span className="text-right">
                        {match.summary && match.summary.a !== "–" && (
                          <span className="block score text-lg">
                            {match.summary.a}-{match.summary.b}
                          </span>
                        )}
                        {match.status !== "completed" && (
                          <MatchState match={match} timezone={event.timezone} />
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {list.length > 60 && (
                <p className="mt-2 text-sm text-muted-foreground">
                  Showing 60 of {list.length}. Use the filters to find the rest.
                </p>
              )}
            </section>
          ))}
        </div>
        {selected && (
          <div className="min-w-0 lg:sticky lg:top-6">
            <Link
              href={link()}
              className="mb-3 inline-flex h-11 items-center font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground lg:hidden"
            >
              Back to all matches
            </Link>
            <MatchPanel
              // A new match gets a fresh form.
              key={`${selected.match.id}:${selected.match.status === "completed"}`}
              match={selected.match}
              rules={selected.item.rules}
              timezone={event.timezone}
              history={history}
              can={{ manage: canManage, score: canScore(selected.item.id) }}
            />
          </div>
        )}
      </div>
    </>
  );
}
