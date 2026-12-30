"use client";

import { ClipboardPen } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";
import { editMatchAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { DateTimeInput } from "@/components/ui/date-time";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { inText } from "@/lib/utils";
import { useRun } from "./run";

export interface EditableMatch {
  id: string;
  version: number;
  label: string;
  /** Everyone plays once in a round, so players of one round swap. */
  round: number;
  /** Wall clock in the event's timezone, or empty. */
  at: string;
  venue: string;
  hasScore: boolean;
  /** Both places follow from another match and cannot be chosen. */
  follows: boolean;
  sides: {
    entryId: string | null;
    name: string;
    /** Where the player comes from by the results. */
    source: string;
    fixed: boolean;
    bye: boolean;
  }[];
}

const EditContext = createContext<((matchId: string) => void) | null>(null);

/** Lets an organiser change any match of the bracket inside it. */
export function BracketEditor({
  matches,
  entries,
  children,
}: {
  matches: EditableMatch[];
  entries: { id: string; name: string }[];
  children: ReactNode;
}) {
  const [id, setId] = useState<string | null>(null);
  const match = matches.find((item) => item.id === id);
  return (
    <EditContext value={setId}>
      {children}
      <Dialog
        open={match !== undefined}
        onOpenChange={() => setId(null)}
        title={match ? `Edit ${inText(match.label)}` : ""}
        description="Later matches follow from what you save here."
      >
        {match && (
          <EditForm
            // Someone else may have changed it in the meantime.
            key={`${match.id}:${match.version}`}
            match={match}
            others={matches.filter((item) => item.round === match.round)}
            entries={entries}
            close={() => setId(null)}
          />
        )}
      </Dialog>
    </EditContext>
  );
}

/** A box of the bracket that opens the editor. */
export function EditMatchButton({
  matchId,
  label,
  className,
  children,
}: {
  matchId: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  const edit = useContext(EditContext)!;
  return (
    <button
      type="button"
      aria-label={`Edit ${label}`}
      className={className}
      onClick={() => edit(matchId)}
    >
      {children}
    </button>
  );
}

function EditForm({
  match,
  others,
  entries,
  close,
}: {
  match: EditableMatch;
  others: EditableMatch[];
  entries: { id: string; name: string }[];
  close: () => void;
}) {
  const { run, pending } = useRun();
  const before = match.sides.map((side) => (side.fixed ? side.entryId! : ""));
  const [players, setPlayers] = useState(before);
  const [keepScore, setKeepScore] = useState(true);
  const [at, setAt] = useState(match.at);
  const [venue, setVenue] = useState(match.venue);
  const moved = players.some((player, index) => player !== before[index]);
  // By the results again, nobody can say whose score it was.
  const released = players.some((player, index) => !player && before[index]);
  const canKeep = match.hasScore && moved && !released;
  const places = new Map(
    others.flatMap((item) =>
      item.sides.flatMap((side) =>
        side.entryId ? [[side.entryId, item] as const] : [],
      ),
    ),
  );

  const player = (index: number) => {
    const side = match.sides[index]!;
    const chosen = players[index]!;
    const from = places.get(chosen);
    return (
      <Field
        key={index}
        label={index ? "Second player" : "First player"}
        hint={
          chosen && chosen !== side.entryId && from
            ? `Swaps places${from === match ? "" : ` with ${side.name} in ${inText(from.label)}`}.`
            : chosen && side.fixed && chosen === side.entryId
              ? "Set by hand. Choose the first line to follow the results again."
              : undefined
        }
      >
        {(props) => (
          <Select
            {...props}
            disabled={side.bye || match.follows}
            value={chosen}
            onChange={(event) =>
              setPlayers(
                players.map((now, at) =>
                  at === index ? event.target.value : now,
                ),
              )
            }
          >
            <option value="">
              {side.bye
                ? "Bye"
                : side.fixed || !side.entryId
                  ? `By the results: ${side.source}`
                  : `By the results: ${side.name}`}
            </option>
            {entries
              .filter((entry) => side.fixed || entry.id !== side.entryId)
              .map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
          </Select>
        )}
      </Field>
    );
  };

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const result = await run(
          (confirmed) =>
            editMatchAction({
              matchId: match.id,
              version: match.version,
              confirmed,
              players: players.map((id) => id || null) as [
                string | null,
                string | null,
              ],
              keepScore: canKeep && keepScore,
              scheduledAt: at,
              venue,
            }),
          { success: "Match saved" },
        );
        if (result?.ok) close();
      }}
    >
      {player(0)}
      {player(1)}
      {match.follows && (
        <p className="text-sm text-muted-foreground">
          The players are those of the first match of the final. Change them
          there.
        </p>
      )}
      {canKeep && (
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-primary"
            checked={keepScore}
            onChange={(event) => setKeepScore(event.target.checked)}
          />
          Keep the score that is entered for this match
        </label>
      )}
      <Field label="Time">
        {(props) => (
          <DateTimeInput {...props} label="Time" value={at} onChange={setAt} />
        )}
      </Field>
      <Field label="Place">
        {(props) => (
          <Input
            {...props}
            maxLength={60}
            placeholder="Board 1"
            value={venue}
            onChange={(event) => setVenue(event.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Button asChild variant="secondary">
          <Link href={`/admin/matches?m=${match.id}`}>
            <ClipboardPen aria-hidden /> Score
          </Link>
        </Button>
        <Button type="submit" pending={pending}>
          Save match
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        A name is misspelt?{" "}
        <Link href="/admin/participants" className="text-primary underline">
          Correct it under Participants
        </Link>{" "}
        and it changes everywhere.
      </p>
    </form>
  );
}
