import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageMotion } from "@/components/site/page-motion";
import { ChampionCard, OpenEvent } from "@/components/sports/champion-card";
import { getSnapshot } from "@/server/public";

export const metadata: Metadata = { title: "Champions" };

/** Who won what: one champion for every event. */
export default async function ChampionsPage() {
  const snapshot = await getSnapshot();
  if (!snapshot) notFound();
  const { competitions } = snapshot;
  const decided = competitions.filter((item) => item.status === "completed");
  const open = competitions.filter((item) => item.status !== "completed");
  return (
    <PageMotion>
      <section className="patterned">
        <div className="page flex flex-wrap items-end justify-between gap-x-12 gap-y-6 pt-8 pb-10 lg:pt-14 lg:pb-14">
          <h1 className="sporty text-title">Champions</h1>
          {competitions.length > 0 && (
            <div className="w-full sm:w-80">
              <p>
                <span className="score text-3xl text-champion">
                  {decided.length}
                </span>{" "}
                <span className="text-muted-foreground">
                  of {competitions.length} events decided
                </span>
              </p>
              <span className="mt-2.5 flex gap-1.5" aria-hidden>
                {[...decided, ...open].map((item, index) => (
                  <span
                    key={item.id}
                    className={
                      index < decided.length
                        ? "h-2 flex-1 -skew-x-[20deg] bg-gold"
                        : "h-2 flex-1 -skew-x-[20deg] bg-input/60"
                    }
                  />
                ))}
              </span>
            </div>
          )}
        </div>
      </section>
      <div className="page space-y-14 pt-8 lg:pt-10">
        {decided.length > 0 && (
          <ul className="grid gap-4 lg:grid-cols-2 lg:gap-5">
            {decided.map((item, index) => (
              <li
                key={item.id}
                className="grid animate-rise lg:last:odd:col-span-2"
                style={{ animationDelay: `${index * 0.09}s` }}
              >
                <ChampionCard competition={item} />
              </li>
            ))}
          </ul>
        )}
        {open.length > 0 && (
          <section>
            <h2 className="mb-5 sporty text-heading">Still to be decided</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {open.map((item) => (
                <li key={item.id} className="grid">
                  <OpenEvent competition={item} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </PageMotion>
  );
}
