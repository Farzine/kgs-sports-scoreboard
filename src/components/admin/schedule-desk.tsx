"use client";

import { CalendarPlus, Wand2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  addExtraMatchAction,
  fillScheduleAction,
  scheduleMatchAction,
} from "@/app/admin/actions";
import { Emblem } from "@/components/brand/emblem";
import { Badge, LiveBadge, STATUS_LABELS } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DateTimeInput } from "@/components/ui/date-time";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { cn, plural } from "@/lib/utils";
import type { Sport } from "@/sports";
import type { MatchStatus } from "@/tournament/types";
import { useRun } from "./run";

export interface ScheduleItem {
  id: string;
  sport: Sport;
  title: string;
  detail: string;
  status: MatchStatus;
  /** Wall clock in the event's timezone, or empty. */
  at: string;
  venue: string;
  clash: boolean;
}

export function ScheduleRow({
  item,
  canManage,
}: {
  item: ScheduleItem;
  canManage: boolean;
}) {
  const { run, pending } = useRun();
  const [at, setAt] = useState(item.at);
  const [venue, setVenue] = useState(item.venue);
  const changed = at !== item.at || venue !== item.venue;
  const open = canManage && item.status !== "completed";
  return (
    <li
      className={cn(
        "border-t border-border px-4 py-3 first:border-t-0",
        item.clash && "shadow-[inset_3px_0_var(--gold)]",
      )}
    >
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 lg:grid-cols-[minmax(0,1fr)_25rem_9rem_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            () =>
              scheduleMatchAction({ matchId: item.id, scheduledAt: at, venue }),
            { success: "Schedule saved" },
          );
        }}
      >
        <div className="col-span-full flex min-w-0 items-center gap-3 lg:col-span-1">
          <Emblem sport={item.sport} className="size-9" />
          <Link
            href={`/admin/matches?m=${item.id}`}
            className="min-w-0 flex-1 hover:underline"
          >
            <span className="block truncate font-semibold">{item.title}</span>
            <span className="block truncate text-sm text-muted-foreground">
              {item.detail}
            </span>
          </Link>
          {item.status === "live" && <LiveBadge className="text-xs" />}
          {item.status === "completed" && (
            <Badge tone="good">{STATUS_LABELS.completed}</Badge>
          )}
        </div>
        <DateTimeInput
          label={`Time of ${item.title}`}
          className="col-span-full lg:col-span-1"
          disabled={!open}
          value={at}
          onChange={setAt}
        />
        <Input
          aria-label={`Place of ${item.title}`}
          placeholder="Place"
          list="venues"
          maxLength={60}
          className={cn(!canManage && "max-lg:col-span-full")}
          disabled={!open}
          value={venue}
          onChange={(event) => setVenue(event.target.value)}
        />
        {canManage && (
          <Button
            type="submit"
            variant={changed ? "primary" : "ghost"}
            disabled={!changed}
            pending={pending}
          >
            Save
          </Button>
        )}
      </form>
    </li>
  );
}

interface Option {
  id: string;
  name: string;
  minutes: number;
  start: string;
  venue: string;
  /** Empty for ranked rounds, where single matches make no sense. */
  entries: { id: string; name: string }[];
  open: number;
}

export function ScheduleTools({
  competitions,
  adding,
}: {
  competitions: Option[];
  adding: boolean;
}) {
  const [open, setOpen] = useState<"fill" | "add" | null>(
    adding ? "add" : null,
  );
  const close = () => setOpen(null);
  return (
    <>
      <Button onClick={() => setOpen("fill")}>
        <Wand2 aria-hidden /> Plan times again
      </Button>
      <Button variant="secondary" onClick={() => setOpen("add")}>
        <CalendarPlus aria-hidden /> Create match
      </Button>
      <Dialog
        open={open === "fill"}
        onOpenChange={close}
        title="Plan times again"
        description="The draw has planned every match already. This gives the open matches of one competition new times and places, round by round. Times you set by hand are replaced."
      >
        <FillForm
          competitions={competitions.filter((item) => item.open)}
          close={close}
        />
      </Dialog>
      <Dialog
        open={open === "add"}
        onOpenChange={close}
        title="Create match"
        description="The draw already makes every match of a competition. Use this for a decider or a friendly. It does not count for the standings."
      >
        <AddForm
          competitions={competitions.filter((item) => item.entries.length > 1)}
          close={close}
        />
      </Dialog>
    </>
  );
}

function FillForm({
  competitions,
  close,
}: {
  competitions: Option[];
  close: () => void;
}) {
  const { run, pending } = useRun();
  const [id, setId] = useState(competitions[0]?.id);
  const chosen = competitions.find((item) => item.id === id);
  const [start, setStart] = useState(chosen?.start ?? "");
  if (!chosen) return <p>There are no open matches. Make a draw first.</p>;
  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const result = await run(
          () =>
            fillScheduleAction({
              competitionId: chosen.id,
              start,
              minutes: Number(data.get("minutes")),
              venues: String(data.get("venues"))
                .split(",")
                .map((name) => name.trim())
                .filter(Boolean),
            }),
          { success: `${plural(chosen.open, "match", "matches")} scheduled` },
        );
        if (result?.ok) close();
      }}
    >
      <Field label="Competition">
        {(props) => (
          <Select
            {...props}
            value={id}
            onChange={(event) => {
              const next = event.target.value;
              setId(next);
              setStart(competitions.find((item) => item.id === next)!.start);
            }}
          >
            {competitions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.open} open)
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div key={id} className="grid gap-4 sm:grid-cols-2">
        <Field label="First match" className="sm:col-span-2">
          {(props) => (
            <DateTimeInput
              {...props}
              label="First match"
              required
              value={start}
              onChange={setStart}
            />
          )}
        </Field>
        <Field label="Minutes per match" className="sm:col-span-2">
          {(props) => (
            <Input
              {...props}
              name="minutes"
              type="number"
              min={1}
              max={480}
              required
              defaultValue={chosen.minutes}
            />
          )}
        </Field>
        <Field
          label="Tables, boards or consoles"
          hint="Separate them with commas. That many matches run at the same time."
          className="sm:col-span-2"
        >
          {(props) => (
            <Input
              {...props}
              name="venues"
              required
              placeholder="Table 1, Table 2"
              defaultValue={chosen.venue}
            />
          )}
        </Field>
      </div>
      <Button type="submit" className="w-full" pending={pending}>
        Fill in {plural(chosen.open, "match", "matches")}
      </Button>
    </form>
  );
}

function AddForm({
  competitions,
  close,
}: {
  competitions: Option[];
  close: () => void;
}) {
  const { run, pending } = useRun();
  const [id, setId] = useState(competitions[0]?.id);
  const chosen = competitions.find((item) => item.id === id);
  if (!chosen) return <p>First add at least two players to a competition.</p>;
  const player = (name: "a" | "b", label: string, index: number) => (
    <Field label={label}>
      {(props) => (
        <Select {...props} name={name} defaultValue={chosen.entries[index]!.id}>
          {chosen.entries.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const result = await run(
          () =>
            addExtraMatchAction({
              competitionId: chosen.id,
              a: String(data.get("a")),
              b: String(data.get("b")),
              note: String(data.get("note")),
            }),
          { success: "Match created. Give it a time below." },
        );
        if (result?.ok) close();
      }}
    >
      <Field label="Competition">
        {(props) => (
          <Select
            {...props}
            value={id}
            onChange={(event) => setId(event.target.value)}
          >
            {competitions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div key={id} className="grid gap-4 sm:grid-cols-2">
        {player("a", "First player", 0)}
        {player("b", "Second player", 1)}
      </div>
      <Field label="What it is for (optional)">
        {(props) => (
          <Input
            {...props}
            name="note"
            maxLength={80}
            placeholder="Decider for second place in group B"
          />
        )}
      </Field>
      <Button type="submit" className="w-full" pending={pending}>
        Create match
      </Button>
    </form>
  );
}
