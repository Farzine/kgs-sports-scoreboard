import Link from "next/link";
import type { CSSProperties } from "react";
import { Emblem } from "@/components/brand/emblem";
import { LiveBadge } from "@/components/ui/badge";
import { liveMatches, nextMatches, recentMatches } from "@/lib/select";
import { formatClock } from "@/lib/time";
import { cn, plural } from "@/lib/utils";
import type { CompetitionView, MatchView } from "@/server/views";
import { FORMAT_LABELS, sports, type Format, type Sport } from "@/sports";

// How far each emblem hangs below the top of the tail, on wide screens.
const DROP = ["lg:mt-0", "lg:mt-14", "lg:mt-4", "lg:mt-16", "lg:mt-6"];

const formatName = (format: Format) =>
  format === "swiss" ? "Swiss system" : FORMAT_LABELS[format].toLowerCase();

function versus(match: MatchView) {
  return match.sides.length
    ? match.sides.map((side) => side.name).join(" v ")
    : match.label;
}

/** What someone who follows this sport wants to know right now. */
function headline(competitions: CompetitionView[], timezone: string) {
  const matches = competitions.flatMap((item) => item.matches);
  const [live] = liveMatches(matches);
  if (live) return { label: "Now playing", text: versus(live) };
  const [next] = nextMatches(matches);
  if (next)
    return {
      label: next.scheduledAt
        ? `Next at ${formatClock(next.scheduledAt, timezone)}`
        : "Next",
      text: versus(next),
    };
  const done = competitions.find((item) => item.status === "completed");
  const champion = done?.entries.find(
    (entry) =>
      entry.id === done.placements.find((row) => row.place === 1)?.entryId,
  );
  if (champion) return { label: "Champion", text: champion.name };
  const [last] = recentMatches(matches);
  if (last)
    return {
      label: "Latest result",
      text: last.summary
        ? `${last.sides[0]!.name} ${last.summary.a}-${last.summary.b} ${last.sides[1]!.name}`
        : last.label,
    };
  return { label: "", text: "The draw will be published soon." };
}

/** Five sports tied to one kite: its tail, with an emblem as every bow. */
export function SportsTail({
  sports: list,
  competitions,
  timezone,
}: {
  sports: Sport[];
  competitions: CompetitionView[];
  timezone: string;
}) {
  return (
    <div className="relative">
      <svg
        viewBox="0 0 1000 120"
        preserveAspectRatio="none"
        aria-hidden
        className="absolute inset-x-0 top-0 hidden h-36 w-full overflow-visible lg:block"
      >
        <path
          d="M1000 -62 C 1010 20 950 62 900 62 S 800 118 700 118 S 600 58 500 58 S 400 112 300 112 S 200 44 100 44 S 0 96 -40 80"
          fill="none"
          stroke="var(--input)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        aria-hidden
        className="absolute inset-y-8 left-8.5 w-px bg-input/70 lg:hidden"
      />
      <ul
        className="relative grid lg:grid-cols-[repeat(var(--sports),minmax(0,1fr))] lg:gap-4"
        style={{ "--sports": list.length } as CSSProperties}
      >
        {list.map((sport, index) => {
          const mine = competitions.filter((item) => item.sport === sport);
          const matches = mine.flatMap((item) => item.matches);
          const live = liveMatches(matches).length;
          const people = new Set(
            mine.flatMap((item) =>
              item.entries.flatMap((entry) =>
                entry.people.map((person) => person.id),
              ),
            ),
          ).size;
          const news = headline(mine, timezone);
          const formats = [
            ...new Set(mine.map((item) => formatName(item.format))),
          ];
          return (
            <li key={sport} data-sport={sport} className={DROP[index]}>
              <Link
                href={`/sports/${sport}`}
                className="group flex gap-4 rounded-lg py-3 lg:flex-col lg:items-center lg:gap-3 lg:p-2 lg:text-center"
              >
                <span className="relative rounded-full bg-background p-1.5 transition-transform duration-300 group-hover:-rotate-6">
                  <Emblem sport={sport} className="size-14 lg:size-24" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-3 lg:justify-center">
                    <span className="text-xl font-bold transition-colors group-hover:text-sport">
                      {sports[sport].name}
                    </span>
                    {live > 0 && (
                      <LiveBadge className="lg:hidden">{live} live</LiveBadge>
                    )}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {people > 0
                      ? `${plural(people, sports[sport].entryNoun)}, ${formats.join(" and ")}`
                      : "Players to be announced"}
                  </span>
                  <span
                    className={cn(
                      "mt-2 block text-sm lg:mt-3",
                      live && "lg:mt-2",
                    )}
                  >
                    {live > 0 && (
                      <LiveBadge className="mb-1 hidden lg:inline-flex">
                        {live} live
                      </LiveBadge>
                    )}
                    <span className="line-clamp-2 leading-snug">
                      {news.label && (
                        <span className="text-muted-foreground">
                          {news.label}:{" "}
                        </span>
                      )}
                      {news.text}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
