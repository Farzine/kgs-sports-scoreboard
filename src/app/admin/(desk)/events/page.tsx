import type { Metadata } from "next";
import { EventDesk } from "@/components/admin/event-desk";
import { PageTitle } from "@/components/admin/page-title";
import { can } from "@/server/permissions";
import { getWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Events" };

export default async function EventsPage() {
  const { user, events, event } = await getWorkspace();
  return (
    <>
      <PageTitle title="Events">
        One event is shown on the public site at a time.
      </PageTitle>
      <EventDesk
        events={events.map(
          ({
            id,
            slug,
            title,
            description,
            date,
            timezone,
            venue,
            ...rest
          }) => ({
            id,
            slug,
            title,
            description,
            date,
            timezone,
            venue,
            status: rest.status,
            featured: rest.featured,
            sports: rest.sports,
          }),
        )}
        currentId={event?.id}
        canCreate={can(user, "system")}
        canEdit={events
          .filter(({ id }) => can(user, "manage", { eventId: id }))
          .map(({ id }) => id)}
      />
    </>
  );
}
