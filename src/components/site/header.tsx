"use client";

import { CalendarClock, House, LayoutGrid, Trophy, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { Emblem } from "@/components/brand/emblem";
import { SportTile } from "@/components/sports/sport-tile";
import { LiveBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { QuickLink } from "@/components/ui/quick-link";
import { cn } from "@/lib/utils";
import type { Sport } from "@/sports";

export interface NavSport {
  sport: Sport;
  name: string;
  live: number;
}

interface Props {
  sports: NavSport[];
  live: number;
  leaderboard: boolean;
}

const TAB =
  "group flex flex-col items-center justify-center gap-1 text-xs font-semibold text-muted-foreground aria-[current]:text-primary data-[state=open]:text-primary";

/** The bar at the top and, on phones and tablets, tabs under the thumb. */
export function Header({ sports, live, leaderboard }: Props) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const pages = [
    { href: "/schedule", name: "Schedule", icon: CalendarClock },
    ...(leaderboard
      ? [{ href: "/leaderboard", name: "Champions", icon: Trophy }]
      : []),
  ];
  const current = (href: string) =>
    path === href ? ("page" as const) : undefined;
  const item =
    "group relative isolate flex items-center gap-2 px-3.5 text-[0.95rem] sporty transition-colors duration-200 xl:px-4.5 hover:text-primary-foreground aria-[current]:text-primary-foreground";
  // A plate in the colour of the sport that shoots up behind the words.
  const plate = (
    <span
      aria-hidden
      className="absolute inset-x-1 inset-y-3 -z-10 origin-bottom scale-y-0 -skew-x-[10deg] rounded-[3px] bg-primary transition-transform duration-200 ease-out group-hover:scale-y-100 group-aria-[current]:scale-y-100"
    />
  );

  return (
    <>
      <header className="sticky top-0 z-40 bg-background [view-transition-name:site-header]">
        <div className="page flex h-14 items-stretch gap-4 lg:h-18 lg:gap-6">
          <Link
            href="/"
            aria-label="Kite Championship, home"
            className="flex shrink-0 items-center transition-transform duration-200 hover:scale-[1.04]"
          >
            <Image
              src="/brand/kite-games-studio.svg"
              alt=""
              width={149}
              height={40}
              priority
              unoptimized
              className="h-8 w-auto lg:h-9"
            />
          </Link>
          <nav aria-label="Main" className="hidden flex-1 lg:block">
            <ul className="flex h-full items-stretch">
              {sports.map(({ sport, name }) => (
                <li key={sport} data-sport={sport} className="flex">
                  <QuickLink
                    href={`/sports/${sport}`}
                    aria-current={current(`/sports/${sport}`)}
                    className={cn(item, "text-foreground")}
                  >
                    {plate}
                    <Emblem
                      sport={sport}
                      className="size-6 transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-140 group-hover:drop-shadow-[0_0_1.5px_rgb(0_0_0/0.9)] group-aria-[current]:scale-125 group-aria-[current]:drop-shadow-[0_0_1.5px_rgb(0_0_0/0.9)]"
                    />
                    {name}
                  </QuickLink>
                </li>
              ))}
              {pages.map(({ href, name }, index) => (
                <li key={href} className={cn("flex", !index && "ml-auto")}>
                  <QuickLink
                    href={href}
                    aria-current={current(href)}
                    className={cn(item, "text-muted-foreground")}
                  >
                    {plate}
                    {name}
                  </QuickLink>
                </li>
              ))}
            </ul>
          </nav>
          {live > 0 && (
            <Link
              href="/#live"
              className="ml-auto flex items-center transition-transform duration-200 hover:scale-105 lg:ml-0"
            >
              <LiveBadge className="text-sm">{live} live</LiveBadge>
            </Link>
          )}
        </div>
        <div aria-hidden className="h-1 bg-border">
          <div className="h-full scroll-bar" />
        </div>
      </header>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] [view-transition-name:site-tabs] lg:hidden"
      >
        <ul className="mx-auto grid h-16 max-w-xl auto-cols-fr grid-flow-col">
          <li className="grid">
            <QuickLink href="/" aria-current={current("/")} className={TAB}>
              <House className="size-5.5" aria-hidden />
              Home
            </QuickLink>
          </li>
          <li className="grid">
            <Dialog.Root open={open} onOpenChange={setOpen}>
              <Dialog.Trigger
                aria-label="Sports menu"
                aria-current={path.startsWith("/sports/") ? "true" : undefined}
                className={TAB}
              >
                <LayoutGrid className="size-5.5" aria-hidden />
                Sports
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 duration-200 data-[state=open]:animate-in data-[state=open]:fade-in" />
                <Dialog.Content
                  aria-describedby={undefined}
                  className="fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-background px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] duration-300 data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom"
                >
                  <div className="mx-auto max-w-2xl">
                    <div className="mb-3 flex items-center justify-between">
                      <Dialog.Title className="sporty text-2xl">
                        Sports
                      </Dialog.Title>
                      <Dialog.Close
                        aria-label="Close menu"
                        className={cn(
                          buttonVariants({ variant: "ghost", size: "icon" }),
                          "-mr-2",
                        )}
                      >
                        <X className="size-6" />
                      </Dialog.Close>
                    </div>
                    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {sports.map((item, index) => (
                        <li
                          key={item.sport}
                          className={cn(
                            // An odd one out gets the whole row.
                            index === sports.length - 1 &&
                              sports.length % 2 === 1 &&
                              "max-sm:col-span-2",
                          )}
                        >
                          <SportTile
                            {...item}
                            className="h-34"
                            onClick={() => setOpen(false)}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </li>
          {pages.map(({ href, name, icon: Icon }) => (
            <li key={href} className="grid">
              <QuickLink
                href={href}
                aria-current={current(href)}
                className={TAB}
              >
                <Icon className="size-5.5" aria-hidden />
                {name}
              </QuickLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
