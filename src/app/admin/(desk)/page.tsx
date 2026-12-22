import {
  CalendarPlus,
  CircleCheck,
  ClipboardPen,
  ExternalLink,
  Radio,
  Trophy,
  UserPlus,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuditList } from "@/components/admin/audit-list";
import { PageTitle } from "@/components/admin/page-title";
import { MatchGrid } from "@/components/sports/match-card";
import { Button } from "@/components/ui/button";
import { attention } from "@/lib/attention";
import { EVENT_STATUS_LABELS } from "@/lib/constants";
import { allMatches, isBye, liveMatches } from "@/lib/select";
import { formatDay } from "@/lib/time";
import { listAudit } from "@/server/audit";
import { listParticipants } from "@/server/participants";
import { getWorkspace } from "@/server/session";
import { getDesk } from "@/server/workspace";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const workspace = await getWorkspace();
  if (!workspace.event) redirect("/admin/events");
  const { user } = workspace;
  const event = workspace.event;
  const [{ competitions, canManage }, { participants }, audit] =
    await Promise.all([
      getDesk(),
      listParticipants(user, event.id),
      listAudit(user, event.id, { kind: "all", person: "", page: 1 }),
    ]);
  const matches = allMatches(competitions).filter((match) => !isBye(match));
  const live = liveMatches(matches);
  const done = matches.filter((match) => match.status === "completed").length;
  const todo = attention(competitions);

  const counts = [
    {
      label: "Live matches",
      value: live.length,
      href: "/admin/matches",
      icon: Radio,
    },
    {
      label: "Matches played",
      value: `${done}/${matches.length}`,
      href: "/admin/matches?show=done",
      icon: ClipboardPen,
    },
    {
      label: "Competitions",
      value: competitions.length,
      href: "/admin/competitions",
      icon: Trophy,
    },
    {
      label: "Participants",
      value: participants.length,
      href: "/admin/participants",
      icon: Users,
    },
  ];
  const quick = [
    ...(canManage
      ? [
          {
            href: "/admin/participants?add=1",
            label: "Add participant",
            icon: UserPlus,
          },
          {
            href: "/admin/competitions/new",
            label: "Create competition",
            icon: Trophy,
          },
          {
            href: "/admin/schedule?add=1",
            label: "Create match",
            icon: CalendarPlus,
          },
        ]
      : []),
    { href: "/admin/matches", label: "Update score", icon: ClipboardPen },
    ...(canManage
      ? [
          {
            href: "/admin/results",
            label: "Finalize results",
            icon: CircleCheck,
          },
        ]
      : []),
    { href: "/", label: "View public scoreboard", icon: ExternalLink },
  ];

  return (
    <>
      <PageTitle title={event.title}>
        {EVENT_STATUS_LABELS[event.status]}, {formatDay(event.date)}.{" "}
        {event.featured
          ? "This event is on the public site."
          : "This event is not on the public site."}
      </PageTitle>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {counts.map(({ label, value, href, icon: Icon }) => (
          <li key={label} className="grid min-w-0">
            <Link
              href={href}
              className="group block rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary"
            >
              <span className="flex items-start justify-between gap-2">
                <span className="score text-4xl">{value}</span>
                <Icon
                  aria-hidden
                  className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary max-[22rem]:hidden"
                />
              </span>
              <span className="mt-2 block text-sm text-muted-foreground">
                {label}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <section className="mt-8">
        <h2 className="sr-only">Quick actions</h2>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
          {quick.map(({ href, label, icon: Icon }) => (
            <li key={label} className="grid">
              <Button
                asChild
                variant="secondary"
                className="h-auto min-h-12 w-full justify-start py-2 text-left whitespace-normal"
              >
                <Link href={href}>
                  <Icon aria-hidden /> {label}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </section>
      {todo.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xl">Needs a decision</h2>
          <ul className="divide-y divide-border rounded-lg border border-gold/50 bg-card">
            {todo.map((item) => (
              <li key={item.text}>
                <Link
                  href={item.href}
                  className="flex min-h-14 items-center px-4 py-2.5 hover:bg-secondary"
                >
                  {item.text}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {live.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xl">Live now</h2>
          <MatchGrid
            matches={live}
            timezone={event.timezone}
            href={(match) => `/admin/matches?m=${match.id}`}
          />
        </section>
      )}
      <section className="mt-10">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 className="text-xl">Recent activity</h2>
          <Link
            href="/admin/audit-logs"
            className="text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Full audit log
          </Link>
        </div>
        <AuditList rows={audit.rows.slice(0, 8)} timezone={event.timezone} />
      </section>
    </>
  );
}
