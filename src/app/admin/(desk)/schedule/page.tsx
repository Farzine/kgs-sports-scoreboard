import type { Metadata } from "next";
import { Filters } from "@/components/admin/filters";
import { PageTitle } from "@/components/admin/page-title";
import { ScheduleRow, ScheduleTools } from "@/components/admin/schedule-desk";
import { Empty } from "@/components/site/section";
import { bySchedule, isBye } from "@/lib/select";
import { toLocalInput } from "@/lib/time";
import { getDesk } from "@/server/workspace";
import { findConflicts, type Booking } from "@/tournament/conflicts";
import { inText } from "@/lib/utils";

export const metadata: Metadata = { title: "Schedule" };

export default async function SchedulePage({
  searchParams,
}: PageProps<"/admin/schedule">) {
  const { event, competitions, canManage } = await getDesk();
  const query = await searchParams;
  const q = String(query.q ?? "").toLowerCase();

  const rows = competitions.flatMap((competition) => {
    const people = new Map(
      competition.entries.map((entry) => [entry.id, entry.people]),
    );
    return competition.matches
      .filter((match) => !isBye(match))
      .map((match) => {
        const title = match.sides.length
          ? match.sides.map((side) => side.name).join(" v ")
          : match.label;
        return {
          match,
          title,
          minutes: competition.matchMinutes,
          people: [
            ...match.sides.map((side) => side.entryId),
            ...match.field.map((slot) => slot.entryId),
          ].flatMap((id) => (id && people.get(id)) || []),
        };
      });
  });

  // Finished matches cannot clash with anything any more.
  const conflicts = findConflicts(
    rows.flatMap(({ match, title, minutes, people }): Booking[] =>
      match.scheduledAt && match.status !== "completed"
        ? [
            {
              id: match.id,
              label: `${title} (${match.competition})`,
              start: new Date(match.scheduledAt),
              minutes,
              venue: match.venue,
              people,
            },
          ]
        : [],
    ),
  );
  const clashing = new Set(conflicts.flatMap((item) => item.matchIds));
  const byId = new Map(rows.map((row) => [row.match.id, row]));
  const shown = bySchedule(rows.map((row) => row.match))
    .map((match) => byId.get(match.id)!)
    .filter(
      ({ match, title }) =>
        (!query.competition || match.competitionId === query.competition) &&
        (query.show === "all"
          ? true
          : query.show === "untimed"
            ? !match.scheduledAt && match.status !== "completed"
            : query.show === "clash"
              ? clashing.has(match.id)
              : match.status !== "completed") &&
        (!q ||
          `${title} ${match.competition} ${match.label} ${match.venue}`
            .toLowerCase()
            .includes(q)),
    );
  const venues = [
    ...new Set(rows.map(({ match }) => match.venue).filter(Boolean)),
  ].sort();

  return (
    <>
      <PageTitle
        title="Schedule"
        actions={
          canManage && (
            <ScheduleTools
              adding={query.add === "1"}
              competitions={competitions.map((item) => ({
                id: item.id,
                name: item.name,
                minutes: item.matchMinutes,
                start:
                  toLocalInput(item.startsAt, event.timezone) ||
                  `${event.date}T10:00`,
                venue:
                  [
                    ...new Set(
                      item.matches.flatMap((match) => match.venue || []),
                    ),
                  ]
                    .sort((x, y) =>
                      x.localeCompare(y, undefined, { numeric: true }),
                    )
                    .join(", ") || item.venue,
                entries:
                  item.format === "rounds"
                    ? []
                    : item.entries.map(({ id, name }) => ({ id, name })),
                open: item.matches.filter(
                  (match) =>
                    match.status === "scheduled" && match.stage !== "extra",
                ).length,
              }))}
            />
          )
        }
      >
        All times are in {event.timezone.replaceAll("_", " ")}.
      </PageTitle>
      {conflicts.length > 0 && (
        <section
          aria-label="Overlaps"
          className="mb-6 rounded-lg border border-gold/60 p-4"
        >
          <h2 className="text-lg text-gold">
            {conflicts.length === 1
              ? "1 overlap"
              : `${conflicts.length} overlaps`}
          </h2>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm">
            {conflicts.slice(0, 50).map((item) => (
              <li key={item.matchIds.join()}>{item.message}</li>
            ))}
          </ul>
        </section>
      )}
      <Filters
        search="Find a player, round or place"
        clear={["add"]}
        selects={[
          {
            name: "competition",
            label: "Competition",
            all: "All competitions",
            options: competitions.map(({ id, name }) => ({
              value: id,
              label: name,
            })),
          },
          {
            name: "show",
            label: "Matches",
            all: "Still to play",
            options: [
              { value: "untimed", label: "Without a time" },
              { value: "clash", label: "Overlapping" },
              { value: "all", label: "Everything" },
            ],
          },
        ]}
      />
      <datalist id="venues">
        {venues.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {shown.length ? (
        <ul className="overflow-hidden rounded-lg border border-border bg-card">
          {shown.map(({ match, title }) => {
            const at = toLocalInput(match.scheduledAt, event.timezone);
            return (
              <ScheduleRow
                key={`${match.id}:${at}:${match.venue}`}
                canManage={canManage}
                item={{
                  id: match.id,
                  sport: match.sport,
                  title,
                  detail: [
                    match.competition,
                    match.sides.length > 0 && inText(match.label),
                    match.note,
                  ]
                    .filter(Boolean)
                    .join(", "),
                  status: match.status,
                  at,
                  venue: match.venue,
                  clash: clashing.has(match.id),
                }}
              />
            );
          })}
        </ul>
      ) : (
        <Empty>
          {rows.length
            ? "No match fits these filters."
            : "Matches appear here once a competition is drawn."}
        </Empty>
      )}
    </>
  );
}
