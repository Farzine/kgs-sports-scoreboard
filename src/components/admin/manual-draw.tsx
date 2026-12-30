"use client";

import { Hand } from "lucide-react";
import { useState } from "react";
import { makeDrawAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/field";
import { plural } from "@/lib/utils";
import type { EntryView } from "@/server/views";
import { fillPairs, openingMatches } from "@/tournament/draw";
import { useRun } from "./run";

/** The organiser says who meets whom in the first round. */
export function ManualDraw({
  competitionId,
  format,
  entries,
  disabled,
}: {
  competitionId: string;
  format: "knockout" | "swiss";
  entries: EntryView[];
  disabled: boolean;
}) {
  const { run, pending } = useRun();
  const [open, setOpen] = useState(false);
  /** Two places for each match, one after the other. */
  const [chosen, setChosen] = useState<(string | null)[]>([]);
  // Entries can change while the choices are kept.
  const places = Array.from(
    { length: openingMatches(format, entries.length) * 2 },
    (_, at) => entries.find((entry) => entry.id === chosen[at])?.id ?? null,
  );
  const pairs = places.flatMap((id, at) =>
    at % 2 ? [] : [[id, places[at + 1]!] as [string | null, string | null]],
  );
  const missing = entries.filter((entry) => !places.includes(entry.id));
  const empty = pairs.findIndex((pair) => !pair[0] && !pair[1]);
  const byes = places.length - entries.length;

  function choose(at: number, id: string | null) {
    const from = id ? places.indexOf(id) : -1;
    // Whoever is in another match swaps places.
    setChosen(
      places.map((now, index) =>
        index === at ? id : index === from ? places[at]! : now,
      ),
    );
  }

  const place = (at: number) => (
    <Select
      aria-label={`Match ${Math.floor(at / 2) + 1}, ${at % 2 ? "second" : "first"} player`}
      className="min-w-0 flex-1 max-sm:basis-full"
      value={places[at] ?? ""}
      onChange={(event) => choose(at, event.target.value || null)}
    >
      <option value="">{byes ? "Empty (bye)" : "Choose"}</option>
      {entries.map((entry) => {
        const match = Math.floor(places.indexOf(entry.id) / 2) + 1;
        return (
          <option key={entry.id} value={entry.id}>
            {entry.name}
            {match > 0 && places[at] !== entry.id && ` (match ${match})`}
          </option>
        );
      })}
    </Select>
  );

  return (
    <Dialog
      wide
      open={open}
      onOpenChange={setOpen}
      title="Draw by hand"
      description={
        <>
          <p>
            Choose who meets in round 1.{" "}
            {format === "knockout"
              ? "The winners of matches 1 and 2 meet next, then those of 3 and 4, and so on."
              : "The first player has the white pieces. Later rounds are paired by the results."}{" "}
            Someone who is in another match swaps places.
          </p>
          {byes > 0 && (
            <p>
              {plural(byes, "place")} {byes === 1 ? "stays" : "stay"} empty.
              Whoever is alone in a match has a bye.
            </p>
          )}
        </>
      }
      trigger={
        <Button variant="secondary" disabled={disabled}>
          <Hand aria-hidden /> Draw by hand
        </Button>
      }
    >
      <ol className="divide-y divide-border rounded-lg border border-border sm:max-h-[42dvh] sm:overflow-y-auto">
        {pairs.map((_, index) => (
          <li
            key={index}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5"
          >
            <span className="w-18 text-sm font-semibold max-sm:w-full">
              Match {index + 1}
            </span>
            {place(index * 2)}
            <span className="text-sm text-muted-foreground max-sm:hidden">
              v
            </span>
            {place(index * 2 + 1)}
          </li>
        ))}
      </ol>
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {missing.length
          ? `Without a match: ${missing
              .slice(0, 4)
              .map((entry) => entry.name)
              .join(
                ", ",
              )}${missing.length > 4 ? ` and ${missing.length - 4} more` : ""}.`
          : empty >= 0
            ? `Match ${empty + 1} has no players. Move someone there.`
            : "Everyone has a place. You can still add or remove players after the draw."}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          variant="secondary"
          disabled={!missing.length}
          onClick={() =>
            setChosen(
              fillPairs(
                pairs,
                missing.map((entry) => entry.id),
              ).flat(),
            )
          }
        >
          Fill the rest
        </Button>
        <Button
          pending={pending}
          disabled={missing.length > 0 || empty >= 0}
          onClick={async () => {
            const result = await run(
              () => makeDrawAction({ competitionId, method: "manual", pairs }),
              { success: "The draw is made and every match has a time" },
            );
            if (result?.ok) setOpen(false);
          }}
        >
          Make the draw
        </Button>
      </div>
    </Dialog>
  );
}
