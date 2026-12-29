import type { Metadata } from "next";
import { Filters } from "@/components/admin/filters";
import { PageTitle } from "@/components/admin/page-title";
import { ParticipantDesk } from "@/components/admin/participant-desk";
import { PARTICIPANT_STATUS_LABELS } from "@/lib/constants";
import { plural } from "@/lib/utils";
import { canCorrectCsv } from "@/server/correct-csv";
import { listParticipants } from "@/server/participants";
import { can } from "@/server/permissions";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Participants" };
/** Seconds. The AI that corrects a CSV file can take up to two minutes. */
export const maxDuration = 150;

export default async function ParticipantsPage({
  searchParams,
}: PageProps<"/admin/participants">) {
  const { user, event } = await requireWorkspace();
  const { participants, teams } = await listParticipants(user, event.id);
  const query = await searchParams;
  const q = String(query.q ?? "").toLowerCase();
  const departments = [
    ...new Set(participants.map((person) => person.department)),
  ]
    .filter(Boolean)
    .sort();
  const competitions = new Map(
    participants.flatMap((person) =>
      person.competitions.map((item) => [item.id, item.name] as const),
    ),
  );
  const people = participants.filter(
    (person) =>
      (!q ||
        [person.name, person.department, person.team, person.email].some(
          (value) => value.toLowerCase().includes(q),
        )) &&
      (!query.department || person.department === query.department) &&
      (!query.status || person.status === query.status) &&
      (!query.competition ||
        (query.competition === "none"
          ? !person.competitions.length
          : person.competitions.some((item) => item.id === query.competition))),
  );
  return (
    <>
      <PageTitle title="Participants">
        {plural(participants.length, "person", "people")} registered
        {people.length !== participants.length && `, ${people.length} shown`}.
      </PageTitle>
      <Filters
        search="Find a person, department or team"
        clear={["add"]}
        selects={[
          {
            name: "department",
            label: "Department",
            all: "All departments",
            options: departments.map((name) => ({ value: name, label: name })),
          },
          {
            name: "competition",
            label: "Competition",
            all: "All competitions",
            options: [
              { value: "none", label: "Not entered anywhere" },
              ...[...competitions].map(([value, label]) => ({ value, label })),
            ],
          },
          {
            name: "status",
            label: "Registration",
            all: "Any registration",
            options: Object.entries(PARTICIPANT_STATUS_LABELS).map(
              ([value, label]) => ({ value, label }),
            ),
          },
        ]}
      />
      <ParticipantDesk
        eventId={event.id}
        people={people}
        teams={teams}
        departments={departments}
        canManage={can(user, "manage", { eventId: event.id })}
        canCorrect={canCorrectCsv()}
        adding={query.add === "1"}
      />
    </>
  );
}
