import type { Metadata } from "next";
import { NewCompetition } from "@/components/admin/competition-form";
import { PageTitle } from "@/components/admin/page-title";
import { Empty } from "@/components/site/section";
import { getDesk } from "@/server/workspace";

export const metadata: Metadata = { title: "New competition" };

export default async function NewCompetitionPage() {
  const { event, canManage } = await getDesk();
  return (
    <>
      <PageTitle title="New competition">
        It stays hidden from the public until you publish it.
      </PageTitle>
      {canManage ? (
        <NewCompetition eventId={event.id} offered={event.sports} />
      ) : (
        <Empty>Only event admins can create competitions.</Empty>
      )}
    </>
  );
}
