"use client";

import { Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { Emblem } from "@/components/brand/emblem";
import { buttonVariants } from "@/components/ui/button";
import { LiveBadge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Sport } from "@/sports";

export interface NavSport {
  sport: Sport;
  name: string;
}

export function Header({
  sports,
  live,
  leaderboard,
}: {
  sports: NavSport[];
  live: number;
  leaderboard: boolean;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const pages = [
    { href: "/schedule", name: "Schedule" },
    ...(leaderboard ? [{ href: "/leaderboard", name: "Champions" }] : []),
  ];
  const current = (href: string) =>
    path === href ? ("page" as const) : undefined;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="page flex h-16 items-center gap-6 lg:h-20">
        <Link
          href="/"
          aria-label="Kite Championship, home"
          className="shrink-0"
        >
          <Image
            src="/brand/kite-games-studio.svg"
            alt=""
            width={149}
            height={40}
            priority
            className="h-9 w-auto lg:h-10"
          />
        </Link>
        <nav aria-label="Main" className="hidden flex-1 lg:block">
          <ul className="flex items-center gap-0.5">
            {sports.map(({ sport, name }) => (
              <li key={sport}>
                <Link
                  href={`/sports/${sport}`}
                  aria-current={current(`/sports/${sport}`)}
                  data-sport={sport}
                  className="flex h-11 items-center gap-2 rounded-full pr-4 pl-2.5 text-sm font-semibold hover:bg-secondary aria-[current]:bg-secondary aria-[current]:text-sport aria-[current]:ring-2 aria-[current]:ring-sport"
                >
                  <Emblem sport={sport} className="size-6" />
                  {name}
                </Link>
              </li>
            ))}
            <li aria-hidden className="mx-2 h-5 w-px bg-border" />
            {pages.map(({ href, name }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={current(href)}
                  className="flex h-11 items-center rounded-full px-4 text-sm font-semibold hover:bg-secondary aria-[current]:bg-secondary"
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {live > 0 && (
            <Link href="/#live" className="flex h-11 items-center px-1">
              <LiveBadge>{live} live</LiveBadge>
            </Link>
          )}
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon" }),
                "-mr-2 lg:hidden",
              )}
              aria-label="Open menu"
            >
              <Menu className="size-6" />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-0 z-50 overflow-y-auto bg-background duration-150 data-[state=open]:animate-in data-[state=open]:fade-in"
              >
                <div className="page flex h-16 items-center justify-between">
                  <Dialog.Title className="text-lg font-semibold">
                    Menu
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
                <nav aria-label="Main" className="page pb-10">
                  <ul>
                    {[
                      { href: "/", name: "Home", sport: null },
                      ...sports.map(({ sport, name }) => ({
                        href: `/sports/${sport}`,
                        name,
                        sport,
                      })),
                      ...pages.map((item) => ({ ...item, sport: null })),
                    ].map(({ href, name, sport }) => (
                      <li
                        key={href}
                        data-sport={sport ?? undefined}
                        className="border-b border-border"
                      >
                        <Link
                          href={href}
                          onClick={() => setOpen(false)}
                          aria-current={current(href)}
                          className="flex h-16 items-center justify-between text-xl font-semibold aria-[current]:text-primary"
                        >
                          {name}
                          {sport && (
                            <Emblem sport={sport} className="size-10" />
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </div>
    </header>
  );
}
