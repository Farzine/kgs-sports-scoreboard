import { Trophy } from "lucide-react";
import { Emblem } from "@/components/brand/emblem";
import { LiveBadge, LiveEdge } from "@/components/ui/badge";
import { QuickLink } from "@/components/ui/quick-link";
import { leader, placed, steps, stillIn } from "@/lib/progress";
import { liveMatches, sportPath } from "@/lib/select";
import { formatClock } from "@/lib/time";
import { cn, plural } from "@/lib/utils";
import type { CompetitionView } from "@/server/views";
import { sports } from "@/sports";
import { StepBars } from "./step-path";

/** The one thing to know about an event: its champion, or who is in front. */
function headline(competition: CompetitionView, timezone: string) {
  const { sport, matches, entries, startsAt, entryKind } = competition;
  const champion = placed(competition, 1);
  if (competition.status === "completed" && champion.length)
    return { label: "Champion", text: champion.join(", "), value: "" };
  const count = plural(
    entries.length,
    entryKind === "solo" ? sports[sport].entryNoun : entryKind,
  );
  if (!matches.some((match) => match.status !== "scheduled"))
    return {
      label: startsAt ? `Starts ${formatClock(startsAt, timezone)}` : "Soon",
      text: count,
      value: "",
    };
  const first = leader(competition);
  if (first) return { label: "In front", text: first.name, value: first.value };
  const left = stillIn(competition);
  return left
    ? {
        label: "Still in the race",
        text: left.length > 4 ? `${left.length} of ${count}` : left.join(", "),
        value: "",
      }
    : { label: "Being played", text: count, value: "" };
}

function EventCard({
  competition,
  timezone,
}: {
  competition: CompetitionView;
  timezone: string;
}) {
  const { sport, name, status } = competition;
  const done = status === "completed";
  const path = steps(competition);
  const live = liveMatches(competition.matches).length > 0;
  const { label, text, value } = headline(competition, timezone);
  const now = path.find((step) => step.state === "now");
  return (
    <QuickLink
      href={sportPath(competition)}
      data-sport={sport}
      className={cn(
        "group striped relative flex w-full flex-col overflow-hidden rounded-lg border border-border bg-card p-5 pt-6 transition-[translate,border-color] duration-200 hover:-translate-y-1 hover:border-sport",
        done && "border-gold/50",
      )}
    >
      {live && <LiveEdge />}
      <span className="flex items-center gap-3">
        <Emblem
          sport={sport}
          className="size-14 transition-transform duration-300 group-hover:scale-115 group-hover:-rotate-6"
        />
        <span className="min-w-0 flex-1">
          <span className="block sporty text-lg leading-[1.05] text-sport">
            {name}
          </span>
          <span className="text-sm text-muted-foreground">
            {done ? "Finished" : (now?.name ?? "Not started")}
          </span>
        </span>
        {live && <LiveBadge className="self-start text-xs" />}
      </span>
      <span className="my-4">
        <StepBars steps={path} />
      </span>
      <span className="flex items-center gap-3">
        {done && (
          <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gold text-background">
            <Trophy className="size-5.5" aria-hidden />
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 w-1/2 animate-sheen bg-linear-to-r from-transparent via-white/80 to-transparent opacity-0"
            />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-muted-foreground">{label}</span>
          <span
            className={cn(
              "block text-xl leading-tight font-bold text-balance",
              done && "text-champion",
            )}
          >
            {text}
          </span>
        </span>
        {value && <span className="score text-lg text-sport">{value}</span>}
      </span>
      {done && (
        <span className="mt-4 grid gap-1.5 border-t border-border pt-3 text-sm">
          {([2, 3] as const).map((place) => {
            const names = placed(competition, place);
            return (
              names.length > 0 && (
                <span key={place} className="flex items-center gap-2.5">
                  <Place place={place} />
                  <span className="truncate">{names.join(", ")}</span>
                </span>
              )
            );
          })}
        </span>
      )}
    </QuickLink>
  );
}

const MEDALS = {
  1: "bg-gold",
  2: "bg-silver",
  3: "bg-bronze",
} as const;

/** A medal with the place written on it. */
export function Place({
  place,
  className,
}: {
  place: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full score text-sm font-bold text-[#17120a]",
        MEDALS[place],
        className,
      )}
    >
      <span className="sr-only">Place </span>
      {place}
    </span>
  );
}

/** Every event with its champion, or how far it is. Decided ones first. */
export function EventBoard({
  competitions,
  timezone,
}: {
  competitions: CompetitionView[];
  timezone: string;
}) {
  const decided = (item: CompetitionView) => item.status === "completed";
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {[
        ...competitions.filter(decided),
        ...competitions.filter((item) => !decided(item)),
      ].map((competition) => (
        <li key={competition.id} className="flex">
          <EventCard competition={competition} timezone={timezone} />
        </li>
      ))}
    </ul>
  );
}
