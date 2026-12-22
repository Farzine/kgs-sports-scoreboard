"use client";

import {
  CalendarClock,
  CalendarDays,
  ClipboardPen,
  History,
  LayoutDashboard,
  LogOut,
  Medal,
  Menu,
  Settings,
  Tv,
  Trophy,
  Users,
  X,
  ExternalLink,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { chooseEventAction, signOutAction } from "@/app/admin/actions";
import { KiteMark } from "@/components/brand/emblem";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { QuickLink } from "@/components/ui/quick-link";
import { cn } from "@/lib/utils";
import { useRun } from "./run";

const LINKS = [
  {
    href: "/admin",
    name: "Dashboard",
    short: "Home",
    icon: LayoutDashboard,
  },
  {
    href: "/admin/matches",
    name: "Score desk",
    short: "Scores",
    icon: ClipboardPen,
  },
  { href: "/admin/results", name: "Results", icon: Medal },
  { href: "/admin/schedule", name: "Schedule", icon: CalendarClock },
  { href: "/admin/competitions", name: "Competitions", icon: Trophy },
  { href: "/admin/participants", name: "Participants", icon: Users },
  { href: "/admin/events", name: "Events", icon: CalendarDays },
  { href: "/admin/settings", name: "Settings", icon: Settings },
  { href: "/admin/audit-logs", name: "Audit log", icon: History },
];
/** The rail of a tablet has room for six of them, a phone for four. */
const RAIL = 6;
const TABS = 4;

const isCurrent = (path: string, href: string) =>
  href === "/admin" ? path === href : path.startsWith(href);

interface Props {
  user: { name: string; role: string };
  events: { id: string; title: string }[];
  eventId: string | undefined;
}

function MenuContent({
  user,
  events,
  eventId,
  close,
}: Props & { close?: () => void }) {
  const path = usePathname();
  const { run, pending } = useRun();
  return (
    <div className="flex h-full flex-col gap-5 p-4">
      <QuickLink
        href="/admin"
        onClick={close}
        className="flex h-11 items-center gap-3 px-2 sporty text-lg leading-none"
      >
        <KiteMark className="h-7 text-primary" />
        Kite Championship
      </QuickLink>
      {events.length > 0 && (
        <label>
          <span className="mb-1.5 block px-2 text-sm text-muted-foreground">
            Event
          </span>
          <Select
            value={eventId}
            disabled={pending}
            onChange={(event) =>
              run(() => chooseEventAction(event.target.value))
            }
          >
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.title}
              </option>
            ))}
          </Select>
        </label>
      )}
      <nav aria-label="Admin" className="flex-1">
        <ul className="space-y-0.5">
          {LINKS.map(({ href, name, icon: Icon }) => (
            <li key={href}>
              <QuickLink
                href={href}
                onClick={close}
                aria-current={isCurrent(path, href) ? "page" : undefined}
                className="flex h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground aria-[current]:bg-primary aria-[current]:text-primary-foreground"
              >
                <Icon className="size-5" aria-hidden />
                {name}
              </QuickLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="space-y-1 border-t border-border pt-4">
        <QuickLink
          href="/"
          className="flex h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-secondary"
        >
          <ExternalLink className="size-5" aria-hidden /> Public site
        </QuickLink>
        <QuickLink
          href="/display"
          className="flex h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-secondary"
        >
          <Tv className="size-5" aria-hidden /> TV display
        </QuickLink>
        <div className="flex items-center justify-between gap-2 px-3 pt-2">
          <p className="min-w-0 text-sm leading-tight">
            <span className="block truncate font-semibold">{user.name}</span>
            <span className="text-muted-foreground">{user.role}</span>
          </p>
          <form action={signOutAction}>
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

/** One stop of the bar on a phone or the rail on a tablet. */
const STOP =
  "flex min-w-0 flex-col items-center justify-center gap-1 text-xs font-semibold text-muted-foreground aria-[current]:text-primary data-[state=open]:text-primary";

/** The whole menu for a desk, a rail for a tablet, tabs for a phone. */
export function AdminNav(props: Props) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const event = props.events.find(({ id }) => id === props.eventId);
  // Pages that only the menu has.
  const elsewhere = LINKS.slice(RAIL).some(({ href }) => isCurrent(path, href));
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-border bg-card xl:block">
        <MenuContent {...props} />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-card px-4 md:hidden">
        <KiteMark className="h-6 text-primary" />
        <p className="min-w-0 flex-1 truncate font-semibold">
          {event?.title ?? "Kite Championship"}
        </p>
        <QuickLink
          href="/"
          aria-label="Public site"
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "-mr-2",
          )}
        >
          <ExternalLink />
        </QuickLink>
      </header>

      <nav
        aria-label="Admin"
        className="z-30 border-border bg-card max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:border-t max-md:pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:w-25 md:shrink-0 md:overflow-y-auto md:border-r xl:hidden"
      >
        <QuickLink
          href="/admin"
          aria-label="Kite Championship, dashboard"
          className="hidden h-16 items-center justify-center md:flex"
        >
          <KiteMark className="h-7 text-primary" />
        </QuickLink>
        <ul className="grid h-16 auto-cols-fr grid-flow-col md:h-auto md:grid-flow-row">
          {LINKS.slice(0, RAIL).map(
            ({ href, name, short, icon: Icon }, index) => (
              <li key={href} className={cn(index >= TABS && "max-md:hidden")}>
                <QuickLink
                  href={href}
                  aria-current={isCurrent(path, href) ? "page" : undefined}
                  className={cn(STOP, "h-full md:h-16")}
                >
                  <Icon className="size-5.5" aria-hidden />
                  {short ?? name}
                </QuickLink>
              </li>
            ),
          )}
          <li>
            <Dialog.Trigger
              aria-label="Open menu"
              aria-current={elsewhere ? "true" : undefined}
              className={cn(STOP, "h-full w-full md:h-16")}
            >
              <Menu className="size-5.5" aria-hidden />
              More
            </Dialog.Trigger>
          </li>
        </ul>
      </nav>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 duration-200 data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 w-76 max-w-[88vw] overflow-y-auto border-r border-border bg-card duration-200 data-[state=open]:animate-in data-[state=open]:slide-in-from-left"
        >
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <Dialog.Close
            aria-label="Close menu"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "absolute top-4 right-2",
            )}
          >
            <X />
          </Dialog.Close>
          <MenuContent {...props} close={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
