"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { saveEntryAction } from "@/app/admin/actions";
import { Checkbox, Input } from "@/components/ui/field";
import type { FieldEntryView, MatchView } from "@/server/views";
import { fieldEngine } from "@/sports";
import type { DartsEntry, DartsRules } from "@/sports/darts";
import type { NfsRun } from "@/sports/nfs";
import { Draft } from "./draft";
import { RunFields } from "./nfs-form";
import { SaveState } from "./parts";

export function EntryFields({
  sport,
  name,
  data,
  rules,
  onChange,
}: {
  sport: MatchView["sport"];
  name: string;
  data: unknown;
  rules: unknown;
  onChange: (data: unknown) => void;
}) {
  if (sport === "nfs")
    return <RunFields run={data as NfsRun} onChange={onChange} />;
  const entry = data as DartsEntry;
  const { turns } = rules as DartsRules;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {Array.from({ length: turns }, (_, index) => (
        <Input
          key={index}
          inputMode="numeric"
          aria-label={`${name}, turn ${index + 1}`}
          className="h-12 w-16 text-center score text-xl sm:w-20"
          // Turns are entered in order, so a gap cannot appear.
          disabled={entry.absent || index > entry.turns.length}
          value={entry.turns[index] ?? ""}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            const text = event.target.value.replace(/\D/g, "").slice(0, 3);
            const next = [...entry.turns];
            if (text) next[index] = Number(text);
            else next.splice(index);
            onChange({ ...entry, turns: next });
          }}
        />
      ))}
      <Checkbox
        label="Absent"
        className="ml-2"
        checked={entry.absent}
        onChange={(event) =>
          onChange({
            turns: event.target.checked ? [] : entry.turns,
            absent: event.target.checked,
          })
        }
      />
    </div>
  );
}

/** One player of a round. Every row saves on its own. */
export function EntryRow({
  match,
  slot,
  rules,
  disabled,
}: {
  match: MatchView;
  slot: FieldEntryView;
  rules: unknown;
  disabled: boolean;
}) {
  const [draft] = useState(() => {
    const engine = fieldEngine(match.sport);
    return new Draft<unknown>(
      slot.data,
      slot.version,
      (data, version) =>
        saveEntryAction({
          matchId: match.id,
          entryId: slot.entryId,
          version,
          data,
        }),
      (data) => engine.impossible(data, rules),
      900,
    );
  });
  const state = useSyncExternalStore(draft.subscribe, draft.get, draft.get);
  useEffect(() => {
    draft.receive(slot.data, slot.version, match.version);
  }, [draft, slot.data, slot.version, match.version]);

  const summary = fieldEngine(match.sport).summary(state.value, rules);
  return (
    <li className="border-t border-border p-4 first:border-t-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="flex min-w-0 gap-x-3 max-sm:flex-col sm:items-baseline">
          <span className="truncate text-lg font-semibold">{slot.name}</span>
          {slot.rank && (
            <span className="text-sm whitespace-nowrap text-muted-foreground">
              Place {slot.rank}
            </span>
          )}
        </span>
        <span className="flex items-center gap-3">
          {(slot.entered || state.state !== "saved") && (
            <span className="score text-2xl">{summary.primary}</span>
          )}
          {(slot.entered || state.state !== "saved") && (
            <SaveState draft={state} compact />
          )}
          {state.state === "stale" && (
            <button
              type="button"
              className="min-h-11 text-sm font-semibold text-primary"
              onClick={() => draft.replace(slot.data, slot.version)}
            >
              Show the latest
            </button>
          )}
        </span>
      </div>
      <fieldset disabled={disabled}>
        <legend className="sr-only">Result of {slot.name}</legend>
        <EntryFields
          sport={match.sport}
          name={slot.name}
          data={state.value}
          rules={rules}
          onChange={draft.change}
        />
      </fieldset>
    </li>
  );
}
