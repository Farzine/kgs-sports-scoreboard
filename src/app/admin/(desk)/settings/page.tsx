import type { Metadata } from "next";
import { PageTitle } from "@/components/admin/page-title";
import {
  AccountDesk,
  DisplayForm,
  LeaderboardForm,
  PasswordForm,
} from "@/components/admin/settings-desk";
import { LinkTabs } from "@/components/ui/tabs";
import { can } from "@/server/permissions";
import { getWorkspace } from "@/server/session";
import { listUsers } from "@/server/users";
import { loadCompetitions } from "@/server/views";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: PageProps<"/admin/settings">) {
  const { tab } = await searchParams;
  const { user, events, event } = await getWorkspace();
  const manages = event && can(user, "manage", { eventId: event.id });
  const tabs = [
    ...(manages
      ? [
          { key: "championship", name: "Championship" },
          { key: "display", name: "TV display" },
        ]
      : []),
    { key: "password", name: "Your password" },
    ...(can(user, "system") ? [{ key: "accounts", name: "Accounts" }] : []),
  ];
  const current = tabs.find((item) => item.key === tab)?.key ?? tabs[0]!.key;
  return (
    <>
      <PageTitle title="Settings">
        {event && `Championship and TV display belong to ${event.title}.`}
      </PageTitle>
      <LinkTabs
        label="Settings"
        className="mb-6"
        current={current}
        tabs={tabs.map((item) => ({
          ...item,
          href: `/admin/settings?tab=${item.key}`,
        }))}
      />
      {current === "championship" && (
        <LeaderboardForm
          key={event!.id}
          eventId={event!.id}
          leaderboard={event!.leaderboard}
        />
      )}
      {current === "display" && (
        <DisplayForm
          key={event!.id}
          eventId={event!.id}
          display={event!.display}
        />
      )}
      {current === "password" && <PasswordForm />}
      {current === "accounts" && (
        <AccountDesk
          accounts={await listUsers(user)}
          ownId={user.id}
          events={events.map(({ id, title }) => ({ id, title }))}
          competitions={
            event
              ? (await loadCompetitions(event.id, false)).map(
                  ({ id, name }) => ({ id, name }),
                )
              : []
          }
        />
      )}
    </>
  );
}
