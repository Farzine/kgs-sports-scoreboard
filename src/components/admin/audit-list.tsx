import { Empty } from "@/components/site/section";
import { formatDateTime } from "@/lib/time";
import type { AuditRow } from "@/server/audit";

const VERBS: Record<string, string> = {
  created: "Created",
  updated: "Changed",
  deleted: "Deleted",
  imported: "Imported",
  score: "Score",
  started: "Started",
  finalized: "Final result",
  corrected: "Corrected result",
  reopened: "Reopened",
  reset: "Reset",
  restored: "Restored",
  cleared: "Cleared",
  scheduled: "Scheduled",
  players: "Players",
  removed: "Removed",
  draw: "Draw",
  entries: "Entries",
  seeds: "Seeding",
  tie: "Tie settled",
  confirmed: "Results confirmed",
  unconfirmed: "Results withdrawn",
  published: "Published",
  unpublished: "Hidden",
  featured: "Shown on the public site",
  // Only in old entries: the ranking across competitions is gone.
  leaderboard: "Points",
  display: "TV display",
  team: "Team",
  password: "Password",
};

export function AuditList({
  rows,
  timezone,
  details = false,
}: {
  rows: (AuditRow & { competition: string })[];
  timezone: string;
  details?: boolean;
}) {
  if (!rows.length) return <Empty>Nothing has happened here yet.</Empty>;
  const show = (value: unknown) => JSON.stringify(value, null, 1);
  return (
    <ol className="divide-y divide-border rounded-lg border border-border bg-card">
      {rows.map((row) => (
        <li key={row.id} className="px-4 py-3">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
            <span className="min-w-0 flex-1 basis-72">
              <span className="font-semibold">
                {VERBS[row.action.split(".")[1]!] ?? row.action}
              </span>{" "}
              {row.summary}
            </span>
            <span className="text-sm text-muted-foreground">
              {/* The other entries name the competition themselves. */}
              {row.action.startsWith("match.") &&
                row.competition &&
                `${row.competition}, `}
              {row.userName}, {formatDateTime(row.at, timezone)}
            </span>
          </div>
          {details && (row.before !== null || row.after !== null) && (
            <details className="mt-1">
              <summary className="min-h-8 text-sm text-muted-foreground">
                Before and after
              </summary>
              <div className="mt-2 grid gap-3 text-xs lg:grid-cols-2">
                {row.before !== null && (
                  <pre className="max-h-72 overflow-auto rounded-md bg-background p-3 whitespace-pre-wrap">
                    {show(row.before)}
                  </pre>
                )}
                {row.after !== null && (
                  <pre className="max-h-72 overflow-auto rounded-md bg-background p-3 whitespace-pre-wrap">
                    {show(row.after)}
                  </pre>
                )}
              </div>
            </details>
          )}
        </li>
      ))}
    </ol>
  );
}
