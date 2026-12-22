import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/admin/page-title";
import { Emblem } from "@/components/brand/emblem";
import { Empty } from "@/components/site/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { COMPETITION_STATUS_LABELS } from "@/lib/constants";
import { isBye } from "@/lib/select";
import { plural } from "@/lib/utils";
import { getDesk } from "@/server/workspace";
import { FORMAT_LABELS } from "@/sports";

export const metadata: Metadata = { title: "Competitions" };

export default async function CompetitionsPage() {
  const { competitions, canManage } = await getDesk();
  return (
    <>
      <PageTitle
        title="Competitions"
        actions={
          canManage && (
            <Button asChild>
              <Link href="/admin/competitions/new">
                <Plus aria-hidden /> Create competition
              </Link>
            </Button>
          )
        }
      >
        Add the players, make the draw, then publish it.
      </PageTitle>
      {!competitions.length && (
        <Empty>There are no competitions in this event yet.</Empty>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {competitions.map((item) => {
          const matches = item.matches.filter((match) => !isBye(match));
          const done = matches.filter((match) => match.status === "completed");
          return (
            <li key={item.id} className="grid min-w-0" data-sport={item.sport}>
              <Link
                href={`/admin/competitions/${item.id}`}
                className="striped grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2.5 overflow-hidden rounded-lg border border-border bg-card p-4 pt-5 transition-colors hover:border-sport sm:grid-cols-[auto_minmax(0,1fr)_auto]"
              >
                <Emblem sport={item.sport} className="size-12 sm:size-14" />
                <span className="min-w-0">
                  <span className="block text-lg leading-tight font-bold">
                    {item.name}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">
                    {FORMAT_LABELS[item.format]},{" "}
                    {plural(item.entries.length, "entry", "entries")}
                    {matches.length > 0 &&
                      `, ${done.length} of ${matches.length} played`}
                  </span>
                </span>
                <span className="flex gap-1.5 max-sm:col-start-2 sm:flex-col sm:items-end">
                  <Badge
                    tone={item.status === "completed" ? "good" : "neutral"}
                  >
                    {COMPETITION_STATUS_LABELS[item.status]}
                  </Badge>
                  {!item.published && <Badge tone="warn">Hidden</Badge>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
