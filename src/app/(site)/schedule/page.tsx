import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Emblem } from "@/components/brand/emblem";
import { Empty } from "@/components/site/section";
import { Score } from "@/components/sports/match-card";
import { LiveBadge } from "@/components/ui/badge";
import { allMatches, bySchedule } from "@/lib/select";
import { formatClock, formatDay, toLocalInput } from "@/lib/time";
import { cn, plural } from "@/lib/utils";
import { getSnapshot } from "@/server/public";
import type { MatchView } from "@/server/views";
import { sports } from "@/sports";

export const metadata: Metadata = { title: "Schedule" };

const FILTERS = [
  { key: "open", name: "Still to play" },
  { key: "all", name: "Whole day" },
  { key: "done", name: "Finished" },
] as const;

export default async function SchedulePage({
  searchParams,
}: PageProps<"/schedule">) {
  const snapshot = await getSnapshot();
  if (!snapshot) notFound();
  const query = await searchParams;
  const { event, competitions } = snapshot;
  const { timezone } = event;
  const sport = event.sports.find((item) => item === query.sport);
  const show =
    FILTERS.find((item) => item.key === query.show)?.key ??
    (event.status === "completed" ? "all" : "open");

  const matches = bySchedule(allMatches(competitions)).filter(
    (match) =>
      (!sport || match.sport === sport) &&
      (show === "all" || (match.status === "completed") === (show === "done")),
  );
  const slots = Map.groupBy(matches, (match) =>
    match.scheduledAt
      ? toLocalInput(match.scheduledAt, timezone).slice(0, 13)
      : "",
  );
  const link = (next: { sport?: string; show?: string }) => {
    const params = new URLSearchParams();
    const values = { sport, show, ...next };
    if (values.sport) params.set("sport", values.sport);
    if (values.show) params.set("show", values.show);
    return `/schedule?${params}`;
  };
  const chip =
    "border-input hover:bg-secondary aria-[current]:bg-secondary aria-[current]:border-foreground flex h-11 items-center gap-2 rounded-md border px-3.5 text-sm font-semibold whitespace-nowrap";

  return (
    <div className="page pt-8 lg:pt-12">
      <h1 className="text-title">Schedule</h1>
      <p className="mt-2 text-muted-foreground">
        {formatDay(event.date)}. Times are in{" "}
        {timezone.split("/").at(-1)!.replaceAll("_", " ")} time.
      </p>
      <nav aria-label="Filter by sport" className="mt-6">
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
          <li>
            <Link
              href={link({ sport: "" })}
              aria-current={sport ? undefined : "true"}
              className={chip}
            >
              All sports
            </Link>
          </li>
          {event.sports.map((item) => (
            <li key={item}>
              <Link
                href={link({ sport: item })}
                aria-current={sport === item ? "true" : undefined}
                data-sport={item}
                className={cn(
                  chip,
                  "aria-[current]:border-sport aria-[current]:text-sport",
                )}
              >
                <Emblem sport={item} className="size-6" />
                {sports[item].name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <nav aria-label="Filter by status" className="mt-2">
        <ul className="flex gap-2">
          {FILTERS.map(({ key, name }) => (
            <li key={key}>
              <Link
                href={link({ show: key })}
                aria-current={show === key ? "true" : undefined}
                className={chip}
              >
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-10 space-y-10">
        {!matches.length && (
          <Empty>
            {show === "open"
              ? "Nothing left to play here."
              : "No matches here yet."}
          </Empty>
        )}
        {[...slots].map(([hour, list]) => (
          <section
            key={hour}
            className="grid gap-3 md:grid-cols-[7rem_minmax(0,1fr)]"
          >
            <h2 className="score text-2xl md:pt-3">
              {hour ? `${hour.slice(11)}:00` : "No set time"}
            </h2>
            <ul className="overflow-hidden rounded-lg border border-border bg-card">
              {list.map((match, index) => (
                <li
                  key={match.id}
                  data-sport={match.sport}
                  className={cn(
                    "border-l-4 border-l-sport bg-card",
                    index > 0 && "border-t border-t-border",
                  )}
                >
                  <Row match={match} timezone={timezone} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function Row({ match, timezone }: { match: MatchView; timezone: string }) {
  return (
    <Link
      href={`/matches/${match.id}`}
      data-status={match.status}
      className="grid grid-cols-[3rem_1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 hover:bg-secondary sm:gap-x-4"
    >
      <span className="score text-lg font-medium text-muted-foreground">
        {match.scheduledAt && formatClock(match.scheduledAt, timezone)}
      </span>
      <Emblem sport={match.sport} className="size-8" />
      <span className="min-w-0">
        <span className="block leading-snug font-medium">
          {match.sides.length
            ? match.sides.map((side, index) => (
                <span
                  key={index}
                  className={cn(!side.known && "text-muted-foreground italic")}
                >
                  {index > 0 && (
                    <span className="text-muted-foreground not-italic">
                      {" "}
                      v{" "}
                    </span>
                  )}
                  {side.name}
                </span>
              ))
            : plural(match.field.length, sports[match.sport].entryNoun)}
        </span>
        <span className="block text-sm text-muted-foreground">
          {match.competition}, {match.label.toLowerCase()}
          {match.venue && <span className="sm:hidden">, {match.venue}</span>}
        </span>
      </span>
      <span className="flex items-center gap-5 text-right">
        <span className="hidden text-sm text-muted-foreground sm:block">
          {match.venue}
        </span>
        <span className="flex min-w-14 flex-col items-end">
          {match.status === "live" && <LiveBadge />}
          {match.summary && match.summary.a !== "–" ? (
            <Score
              value={`${match.summary.a}-${match.summary.b}`}
              className={match.summary.a.length > 4 ? "text-sm" : "text-xl"}
            />
          ) : (
            match.status === "completed" && (
              <span className="text-sm text-muted-foreground">Finished</span>
            )
          )}
        </span>
      </span>
    </Link>
  );
}
