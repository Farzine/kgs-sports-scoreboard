import type { Metadata } from "next";
import Link from "next/link";
import { AuditList } from "@/components/admin/audit-list";
import { Filters } from "@/components/admin/filters";
import { PageTitle } from "@/components/admin/page-title";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/utils";
import { auditFilterSchema, listAudit } from "@/server/audit";
import { requireWorkspace } from "@/server/session";

export const metadata: Metadata = { title: "Audit log" };

export default async function AuditPage({
  searchParams,
}: PageProps<"/admin/audit-logs">) {
  const { user, event } = await requireWorkspace();
  const query = await searchParams;
  const filter = auditFilterSchema.safeParse({
    kind: query.kind || "all",
    person: query.q ?? "",
    page: query.page ?? 1,
  }).data ?? { kind: "all" as const, person: "", page: 1 };
  const { rows, total, pages } = await listAudit(user, event.id, filter);
  const link = (page: number) => {
    const params = new URLSearchParams({ page: String(page) });
    if (filter.kind !== "all") params.set("kind", filter.kind);
    if (filter.person) params.set("q", filter.person);
    return `/admin/audit-logs?${params}`;
  };
  return (
    <>
      <PageTitle title="Audit log">
        Who changed what, and when. {plural(total, "entry", "entries")}.
      </PageTitle>
      <Filters
        search="Find a person"
        clear={["page"]}
        selects={[
          {
            name: "kind",
            label: "Kind of change",
            all: "All changes",
            options: [
              { value: "match", label: "Scores and matches" },
              { value: "competition", label: "Competitions" },
              { value: "participant", label: "Participants" },
              { value: "event", label: "Events" },
              { value: "user", label: "Accounts" },
            ],
          },
        ]}
      />
      <AuditList rows={rows} timezone={event.timezone} details />
      {pages > 1 && (
        <nav
          aria-label="Pages"
          className="mt-6 flex items-center justify-between gap-4"
        >
          <Button
            asChild={filter.page > 1}
            variant="secondary"
            disabled={filter.page <= 1}
          >
            {filter.page > 1 ? (
              <Link href={link(filter.page - 1)}>Newer</Link>
            ) : (
              "Newer"
            )}
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {filter.page} of {pages}
          </span>
          <Button
            asChild={filter.page < pages}
            variant="secondary"
            disabled={filter.page >= pages}
          >
            {filter.page < pages ? (
              <Link href={link(filter.page + 1)}>Older</Link>
            ) : (
              "Older"
            )}
          </Button>
        </nav>
      )}
    </>
  );
}
