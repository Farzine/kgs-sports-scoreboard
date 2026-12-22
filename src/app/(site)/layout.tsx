import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Header } from "@/components/site/header";
import { LiveRefresh } from "@/components/site/live-refresh";
import { allMatches, liveMatches } from "@/lib/select";
import { getSnapshot } from "@/server/public";
import { sports } from "@/sports";

// Always the current scores, never a page from build time.
export const dynamic = "force-dynamic";

export default async function SiteLayout({
  children,
}: {
  children: ReactNode;
}) {
  const snapshot = await getSnapshot();
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-primary px-4 py-3 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <Header
        sports={(snapshot?.event.sports ?? []).map((sport) => ({
          sport,
          name: sports[sport].name,
        }))}
        live={
          snapshot ? liveMatches(allMatches(snapshot.competitions)).length : 0
        }
        leaderboard={snapshot?.leaderboard != null}
      />
      <main id="content" className="flex-1 pb-20">
        {children}
      </main>
      <footer className="border-t border-border">
        <div className="page flex flex-wrap items-center justify-between gap-x-10 gap-y-5 py-8 text-sm text-muted-foreground">
          <Image
            src="/brand/kite-games-studio.svg"
            alt="Kite Games Studio"
            width={149}
            height={40}
            className="h-9 w-auto"
          />
          <p>Scores update by themselves while this page is open.</p>
          <ul className="flex gap-6">
            <li>
              <Link href="/display" className="hover:text-foreground">
                TV display
              </Link>
            </li>
            <li>
              <Link
                href="/admin"
                prefetch={false}
                className="hover:text-foreground"
              >
                Organiser sign-in
              </Link>
            </li>
          </ul>
        </div>
      </footer>
      <LiveRefresh revision={snapshot?.revision ?? "none"} />
    </div>
  );
}
