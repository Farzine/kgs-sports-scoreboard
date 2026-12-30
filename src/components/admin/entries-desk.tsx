"use client";

import { Eye, EyeOff, Shuffle, Trash2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  addEntriesAction,
  addPairAction,
  addTeamAction,
  clearDrawAction,
  deleteCompetitionAction,
  makeDrawAction,
  removeEntryAction,
  setPublishedAction,
  setSeedOrderAction,
  swapPlayersAction,
} from "@/app/admin/actions";
import { Empty } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { cn, plural } from "@/lib/utils";
import { groupName } from "@/tournament/draw";
import type { EntryView } from "@/server/views";
import type { Format } from "@/sports";
import { askToRemove, GroupBoard } from "./group-board";
import { ManualDraw } from "./manual-draw";
import { OrderList } from "./order-list";
import { useRun } from "./run";

interface Person {
  id: string;
  name: string;
  department: string;
}
interface Target {
  id: string;
  name: string;
}

export function PublishButton({
  competition,
  published,
}: {
  competition: Target;
  published: boolean;
}) {
  const { run, pending } = useRun();
  return (
    <Button
      variant={published ? "secondary" : "primary"}
      pending={pending}
      onClick={() =>
        run(
          () =>
            setPublishedAction({
              competitionId: competition.id,
              published: !published,
            }),
          {
            success: published
              ? `${competition.name} is hidden`
              : `${competition.name} is public`,
          },
        )
      }
    >
      {published ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
      {published ? "Hide from public" : "Publish"}
    </Button>
  );
}

export function EntriesDesk({
  competition,
  kind,
  format,
  entries,
  people,
  problem,
  canShuffle,
  groups,
  qualifiers,
  size,
}: {
  competition: Target;
  kind: "solo" | "pair" | "team";
  format: Format;
  entries: EntryView[];
  /** Who can still be added. */
  people: Person[];
  /** Why the draw cannot be made yet, or null. */
  problem: string | null;
  /** A random draw is possible, whatever the groups look like now. */
  canShuffle: boolean;
  /** Entry ids by group, when the competition starts with groups. */
  groups: string[][] | null;
  qualifiers: number;
  /** Most players in a group, when each group is filled by hand. */
  size?: number;
}) {
  const { run, pending } = useRun();
  const { id: competitionId } = competition;
  const draw = (method: "random" | "seeded") =>
    run(() => makeDrawAction({ competitionId, method }), {
      ask: {
        title: "Make the draw?",
        body:
          method === "random"
            ? `Everyone is placed at random. ${groups ? "The groups you see now are replaced. " : ""}You can still add or remove players later.`
            : groups
              ? "The matches are made for the groups as you see them. You can still add or remove players later."
              : "Everyone is placed by their seed, so the best meet late. You can still add or remove players later.",
        action: "Make the draw",
      },
      success: "The draw is made and every match has a time",
    });
  // Groups can be filled one by one, so they are there before anyone enters.
  const board = groups && (entries.length > 0 || kind === "solo");
  const desk = (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <section>
        {!board && (
          <h2 className="mb-3 text-xl">
            {plural(entries.length, "entry", "entries")}
          </h2>
        )}
        {board ? null : entries.length ? (
          <OrderList
            fixed
            value={entries.map((entry) => entry.id)}
            options={entries.map((entry) => ({
              value: entry.id,
              label: entry.name,
            }))}
            onChange={(entryIds) =>
              run(() => setSeedOrderAction({ competitionId, entryIds }))
            }
            extra={(entryId) => (
              <Button
                variant="ghost"
                size="icon"
                disabled={pending}
                aria-label={`Remove ${entries.find((entry) => entry.id === entryId)?.name}`}
                onClick={() =>
                  run(() => removeEntryAction({ competitionId, entryId }))
                }
              >
                <Trash2 />
              </Button>
            )}
          />
        ) : (
          <Empty>Nobody has entered yet.</Empty>
        )}
        <div
          className={cn(
            "rounded-lg border border-border bg-card p-4",
            !board && "mt-6",
          )}
        >
          <h2 className="text-lg">Draw</h2>
          <p className="mt-1 mb-2 text-sm text-muted-foreground">
            {problem ??
              (groups
                ? "Put players into the groups yourself, or let chance decide."
                : "The numbers above are the seeds. They only matter for a seeded draw.")}
          </p>
          <p className="mb-4 text-sm text-muted-foreground">
            The draw makes every match and plans its time and place, from the
            start in the settings. You can change them on the Schedule page.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant={groups ? "secondary" : "primary"}
              disabled={!canShuffle || pending}
              onClick={() => draw("random")}
            >
              <Shuffle aria-hidden /> Draw at random
            </Button>
            <Button
              variant={groups ? "primary" : "secondary"}
              disabled={problem !== null || pending}
              onClick={() => draw("seeded")}
            >
              {groups ? "Draw with these groups" : "Draw by seed"}
            </Button>
            {(format === "knockout" || format === "swiss") && (
              <ManualDraw
                competitionId={competitionId}
                format={format}
                entries={entries}
                disabled={problem !== null || pending}
              />
            )}
          </div>
        </div>
      </section>
      {size === undefined && (
        <section>
          <h2 className="mb-3 text-xl">
            {kind === "solo"
              ? "Add players"
              : kind === "pair"
                ? "Add a pair"
                : "Add a team"}
          </h2>
          {kind === "pair" ? (
            <AddPair competitionId={competitionId} people={people} />
          ) : (
            <AddPeople
              competitionId={competitionId}
              people={people}
              team={kind === "team"}
            />
          )}
        </section>
      )}
    </div>
  );
  if (!board) return desk;
  return (
    <div className="space-y-8">
      <GroupBoard
        competitionId={competitionId}
        groups={groups}
        names={Object.fromEntries(
          entries.map((entry) => [entry.id, entry.name]),
        )}
        qualifiers={qualifiers}
        drawn={false}
        size={size}
        title={size ? "Round 1 groups" : undefined}
        add={
          kind === "solo"
            ? (group) => (
                <AddToGroup
                  competitionId={competitionId}
                  people={people}
                  group={group}
                  room={size ? size - groups[group]!.length : Infinity}
                />
              )
            : undefined
        }
      />
      {desk}
    </div>
  );
}

/** Opens the list of participants for one group. */
function AddToGroup({
  competitionId,
  people,
  group,
  room,
}: {
  competitionId: string;
  people: Person[];
  group: number;
  room: number;
}) {
  const [open, setOpen] = useState(false);
  if (room <= 0) return null;
  const name = `group ${groupName(group)}`;
  return (
    <div className="border-t border-border p-2">
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={`Add players to ${name}`}
        description={`${room === Infinity ? "" : `Choose up to ${room}. `}Players of other groups are not in the list.`}
        trigger={
          <Button
            variant="ghost"
            className="w-full"
            aria-label={`Add players to ${name}`}
          >
            <UserPlus aria-hidden /> Add players
          </Button>
        }
      >
        <AddPeople
          competitionId={competitionId}
          people={people}
          team={false}
          group={group}
          room={room}
          onAdded={() => setOpen(false)}
        />
      </Dialog>
    </div>
  );
}

/** Adds and removes entries once the draw is made, also during play. */
export function LateEntries({
  competition: { id: competitionId },
  kind,
  entries,
  people,
  groups,
  listed,
}: {
  competition: Target;
  kind: "solo" | "pair" | "team";
  entries: EntryView[];
  people: Person[];
  /** How many groups someone can be added to. */
  groups: number;
  /** Everyone is shown with a button to remove them. */
  listed: boolean;
}) {
  const { run, pending } = useRun();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState("");
  const group = choice === "" ? undefined : Number(choice);
  const what = { solo: "players", pair: "a pair", team: "a team" }[kind];
  const props = { competitionId, people, group, onAdded: () => setOpen(false) };
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-xl">
            {kind === "team" ? "Teams" : kind === "pair" ? "Pairs" : "Players"}
          </h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            {plural(entries.length, "entry", "entries")}. Newcomers get their
            matches at once. Everyone else keeps their place and their scores.
          </p>
        </div>
        <Dialog
          open={open}
          onOpenChange={setOpen}
          title={`Add ${what}`}
          description="They join the competition as it is now. You are asked first if this clears a score."
          trigger={
            <Button variant="secondary">
              <UserPlus aria-hidden /> Add {what}
            </Button>
          }
        >
          {groups > 1 && (
            <Field label="Group" className="mb-4">
              {(field) => (
                <Select
                  {...field}
                  value={choice}
                  onChange={(event) => setChoice(event.target.value)}
                >
                  <option value="">The smallest group</option>
                  {Array.from({ length: groups }, (_, index) => (
                    <option key={index} value={index}>
                      Group {groupName(index)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          {kind === "pair" ? (
            <AddPair {...props} />
          ) : (
            <AddPeople {...props} team={kind === "team"} />
          )}
        </Dialog>
      </div>
      {listed && (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex min-h-12 items-center gap-2 rounded-lg border border-border bg-card pr-1 pl-4"
            >
              <span className="min-w-0 flex-1 text-sm leading-tight font-medium">
                {entry.name}
                {groups > 1 && entry.group && (
                  <span className="font-normal text-muted-foreground">
                    , group {entry.group}
                  </span>
                )}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0"
                disabled={pending}
                aria-label={`Remove ${entry.name}`}
                onClick={() =>
                  run(
                    (confirmed) =>
                      removeEntryAction({
                        competitionId,
                        entryId: entry.id,
                        confirmed,
                      }),
                    {
                      ask: askToRemove(entry.name),
                      success: `${entry.name} removed`,
                    },
                  )
                }
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Chooses people who each get an entry, or who enter together as a team. */
function AddPeople({
  competitionId,
  people,
  team,
  group,
  room = Infinity,
  onAdded,
}: {
  competitionId: string;
  people: Person[];
  team: boolean;
  /** Everyone goes into this group. */
  group?: number;
  /** How many can be chosen at most. */
  room?: number;
  onAdded?: () => void;
}) {
  const { run, pending } = useRun();
  const [label, setLabel] = useState("");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const found = people.filter((person) =>
    `${person.name} ${person.department}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  // Someone may have been added elsewhere in the meantime.
  const ids = chosen.filter((id) => people.some((person) => person.id === id));
  if (!people.length)
    return (
      <Empty>
        Every participant of the event is in. Add more people on the
        participants page.
      </Empty>
    );
  const all = found.every((person) => ids.includes(person.id));
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const entry = { competitionId, participantIds: ids };
        const result = await run<unknown>(
          (confirmed) =>
            team
              ? addTeamAction({ ...entry, label, group, confirmed })
              : addEntriesAction({ ...entry, group, confirmed }),
          {
            success: team
              ? `${label} added`
              : `${plural(ids.length, "player")} added`,
          },
        );
        if (!result?.ok) return;
        setChosen([]);
        setLabel("");
        onAdded?.();
      }}
    >
      {team && (
        <Field label="Name of the team" className="mb-4">
          {(props) => (
            <Input
              {...props}
              required
              minLength={2}
              maxLength={60}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
      )}
      <div className="mb-3 flex gap-3">
        <Input
          type="search"
          aria-label="Find a participant"
          placeholder="Find by name or department"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {room === Infinity && (
          <Button
            variant="secondary"
            onClick={() =>
              setChosen(
                all
                  ? ids.filter(
                      (id) => !found.some((person) => person.id === id),
                    )
                  : [...new Set([...ids, ...found.map((person) => person.id)])],
              )
            }
          >
            {all && found.length ? "Clear" : "Select all"}
          </Button>
        )}
      </div>
      <ul
        className={cn(
          "max-h-[26rem] divide-y divide-border overflow-y-auto rounded-lg border border-border",
          // The button below stays in sight in a dialog.
          onAdded && "max-h-[40dvh]",
        )}
      >
        {found.map((person) => (
          <li key={person.id}>
            <Checkbox
              className="px-4 hover:bg-secondary"
              label={person.name}
              hint={person.department}
              checked={ids.includes(person.id)}
              disabled={ids.length >= room && !ids.includes(person.id)}
              onChange={(event) =>
                setChosen(
                  event.target.checked
                    ? [...ids, person.id]
                    : ids.filter((id) => id !== person.id),
                )
              }
            />
          </li>
        ))}
      </ul>
      <Button
        type="submit"
        className="mt-3 w-full"
        pending={pending}
        disabled={!ids.length || ids.length > room}
      >
        {team
          ? `Add team with ${plural(ids.length, "player")}`
          : `Add ${plural(ids.length, "player")}`}
      </Button>
    </form>
  );
}

function AddPair({
  competitionId,
  people,
  group,
  onAdded,
}: {
  competitionId: string;
  people: Person[];
  group?: number;
  onAdded?: () => void;
}) {
  const { run, pending } = useRun();
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [label, setLabel] = useState("");
  const choose = (
    title: string,
    value: string,
    set: (id: string) => void,
    other: string,
  ) => (
    <Field label={title}>
      {(props) => (
        <Select
          {...props}
          required
          value={value}
          onChange={(event) => set(event.target.value)}
        >
          <option value="">Choose a person</option>
          {people
            .filter((person) => person.id !== other)
            .map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
                {person.department && ` (${person.department})`}
              </option>
            ))}
        </Select>
      )}
    </Field>
  );
  return (
    <form
      className="space-y-4 rounded-lg border border-border bg-card p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const result = await run(
          (confirmed) =>
            addPairAction({
              competitionId,
              participantIds: [first, second],
              label,
              group,
              confirmed,
            }),
          { success: "Pair added" },
        );
        if (!result?.ok) return;
        setFirst("");
        setSecond("");
        setLabel("");
        onAdded?.();
      }}
    >
      {choose("First player", first, setFirst, second)}
      {choose("Second player", second, setSecond, first)}
      <Field
        label="Name of the pair (optional)"
        hint="Without one, both names are shown."
      >
        {(props) => (
          <Input
            {...props}
            maxLength={60}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" className="w-full" pending={pending}>
        Add pair
      </Button>
    </form>
  );
}

/** Swaps two places of the first knockout round before it is played. */
export function SwapPlayers({
  places,
}: {
  places: {
    name: string;
    matchId: string;
    version: number;
    side: "a" | "b";
  }[];
}) {
  const { run, pending } = useRun();
  const options = places.map((place, index) => (
    <option key={`${place.matchId}${place.side}`} value={index}>
      {place.name}
    </option>
  ));
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const from = places[Number(data.get("one"))]!;
        const to = places[Number(data.get("two"))]!;
        void run(
          () =>
            swapPlayersAction({
              matchId: from.matchId,
              version: from.version,
              side: from.side,
              other: { matchId: to.matchId, side: to.side },
            }),
          { success: "Players swapped" },
        );
      }}
    >
      <Field label="Swap" className="min-w-40 flex-1">
        {(props) => (
          <Select {...props} name="one">
            {options}
          </Select>
        )}
      </Field>
      <Field label="with" className="min-w-40 flex-1">
        {(props) => (
          <Select {...props} name="two" defaultValue={1}>
            {options}
          </Select>
        )}
      </Field>
      <Button type="submit" variant="secondary" pending={pending}>
        Swap players
      </Button>
    </form>
  );
}

export function DangerZone({
  competition,
  drawn,
}: {
  competition: Target;
  drawn: boolean;
}) {
  const { run, pending } = useRun();
  const router = useRouter();
  const target = {
    competitionId: competition.id,
    confirmName: competition.name,
  };
  return (
    <section className="mt-12 rounded-lg border border-destructive/50 p-4 sm:p-6">
      <h2 className="text-xl">Start over</h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        Both ask for the name of the competition first. The scores that are
        removed are kept in the audit log.
      </p>
      <div className="flex flex-wrap gap-3">
        {drawn && (
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              run(() => clearDrawAction(target), {
                ask: {
                  title: "Clear the draw and all scores?",
                  body: "Every match and score of this competition is removed. The entries stay.",
                  action: "Clear the draw",
                  typed: competition.name,
                  danger: true,
                },
                success: "The draw was cleared",
              })
            }
          >
            Clear the draw
          </Button>
        )}
        <Button
          variant="danger"
          disabled={pending}
          onClick={async () => {
            const result = await run(() => deleteCompetitionAction(target), {
              ask: {
                title: `Delete ${competition.name}?`,
                body: "The competition, its entries, matches and scores are removed.",
                action: "Delete competition",
                typed: competition.name,
                danger: true,
              },
              success: `${competition.name} was deleted`,
            });
            if (result?.ok) router.push("/admin/competitions");
          }}
        >
          Delete competition
        </Button>
      </div>
    </section>
  );
}
