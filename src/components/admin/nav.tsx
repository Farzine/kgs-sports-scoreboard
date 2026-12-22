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
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { chooseEventAction, signOutAction } from "@/app/admin/actions";
import { KiteMark } from "@/components/brand/emblem";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { useRun } from "./run";

const LINKS = [
  { href: "/admin", name: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/matches", name: "Score desk", icon: ClipboardPen },
  { href: "/admin/results", name: "Results", icon: Medal },
  { href: "/admin/schedule", name: "Schedule", icon: CalendarClock },
  { href: "/admin/competitions", name: "Competitions", icon: Trophy },
  { href: "/admin/participants", name: "Participants", icon: Users },
  { href: "/admin/events", name: "Events", icon: CalendarDays },
  { href: "/admin/settings", name: "Settings", icon: Settings },
  { href: "/admin/audit-logs", name: "Audit log", icon: History },
];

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
      <Link
        href="/admin"
        onClick={close}
        className="flex h-11 items-center gap-3 px-2 text-lg font-bold"
      >
        <KiteMark className="h-7 text-primary" />
        Kite Championship
      </Link>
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
          {LINKS.map(({ href, name, icon: Icon }) => {
            const current =
              href === "/admin" ? path === href : path.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={close}
                  aria-current={current ? "page" : undefined}
                  className="flex h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold text-muted-foreground hover:bg-secondary aria-[current]:bg-secondary aria-[current]:text-primary"
                >
                  <Icon className="size-5" aria-hidden />
                  {name}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-1 border-t border-border pt-4">
        <Link
          href="/"
          className="flex h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-secondary"
        >
          <ExternalLink className="size-5" aria-hidden /> Public site
        </Link>
        <Link
          href="/display"
          className="flex h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-secondary"
        >
          <Tv className="size-5" aria-hidden /> TV display
        </Link>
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

export function AdminNav(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 overflow-y-auto border-r border-border bg-card lg:block">
        <MenuContent {...props} />
      </aside>
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card px-4 lg:hidden">
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger
            aria-label="Open menu"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "-ml-2",
            )}
          >
            <Menu className="size-6" />
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto border-r border-border bg-card duration-200 data-[state=open]:animate-in data-[state=open]:slide-in-from-left"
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
        <p className="min-w-0 flex-1 truncate font-semibold">
          {props.events.find((event) => event.id === props.eventId)?.title ??
            "Kite Championship"}
        </p>
        <Link
          href="/admin/matches"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          Scores
        </Link>
      </header>
    </>
  );
}
