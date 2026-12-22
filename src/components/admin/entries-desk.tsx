"use client";

import { Eye, EyeOff, Shuffle, Trash2 } from "lucide-react";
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
import { Checkbox, Field, Input, Select } from "@/components/ui/field";
import { plural } from "@/lib/utils";
import type { EntryView } from "@/server/views";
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
  entries,
  people,
  teams,
  problem,
}: {
  competition: Target;
  kind: "solo" | "pair" | "team";
  entries: EntryView[];
  /** People and teams that can still be added. */
  people: Person[];
  teams: { id: string; name: string }[];
  /** Why the draw cannot be made yet, or null. */
  problem: string | null;
}) {
  const { run, pending } = useRun();
  const { id: competitionId } = competition;
  const draw = (method: "random" | "seeded") =>
    run(() => makeDrawAction({ competitionId, method }), {
      ask: {
        title: "Make the draw?",
        body:
          method === "random"
            ? "Everyone is placed at random. Entries are fixed after this."
            : "Everyone is placed by their seed, so the best meet late. Entries are fixed after this.",
        action: "Make the draw",
      },
      success: "The draw is made",
    });
  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <section>
        <h2 className="mb-3 text-xl">
          {plural(entries.length, "entry", "entries")}
        </h2>
        {entries.length ? (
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
        <div className="mt-6 rounded-lg border border-border bg-card p-4">
          <h2 className="text-lg">Draw</h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {problem ??
              "The numbers above are the seeds. They only matter for a seeded draw."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              disabled={problem !== null || pending}
              onClick={() => draw("random")}
            >
              <Shuffle aria-hidden /> Draw at random
            </Button>
            <Button
              variant="secondary"
              disabled={problem !== null || pending}
              onClick={() => draw("seeded")}
            >
              Draw by seed
            </Button>
          </div>
        </div>
      </section>
      <section>
        <h2 className="mb-3 text-xl">
          {kind === "solo"
            ? "Add players"
            : kind === "pair"
              ? "Add a pair"
              : "Add a team"}
        </h2>
        {kind === "solo" ? (
          <AddPeople competitionId={competitionId} people={people} />
        ) : kind === "pair" ? (
          <AddPair competitionId={competitionId} people={people} />
        ) : (
          <AddTeam competitionId={competitionId} teams={teams} />
        )}
      </section>
    </div>
  );
}

function AddPeople({
  competitionId,
  people,
}: {
  competitionId: string;
  people: Person[];
}) {
  const { run, pending } = useRun();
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
        const result = await run(
          () => addEntriesAction({ competitionId, participantIds: ids }),
          { success: `${plural(ids.length, "player")} added` },
        );
        if (result?.ok) setChosen([]);
      }}
    >
      <div className="mb-3 flex gap-3">
        <Input
          type="search"
          aria-label="Find a participant"
          placeholder="Find by name or department"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Button
          variant="secondary"
          onClick={() =>
            setChosen(
              all
                ? ids.filter((id) => !found.some((person) => person.id === id))
                : [...new Set([...ids, ...found.map((person) => person.id)])],
            )
          }
        >
          {all && found.length ? "Clear" : "Select all"}
        </Button>
      </div>
      <ul className="max-h-[26rem] divide-y divide-border overflow-y-auto rounded-lg border border-border">
        {found.map((person) => (
          <li key={person.id}>
            <Checkbox
              className="px-4 hover:bg-secondary"
              label={person.name}
              hint={person.department}
              checked={ids.includes(person.id)}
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
        disabled={!ids.length}
      >
        Add {plural(ids.length, "player")}
      </Button>
    </form>
  );
}

function AddPair({
  competitionId,
  people,
}: {
  competitionId: string;
  people: Person[];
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
          () =>
            addPairAction({
              competitionId,
              participantIds: [first, second],
              label,
            }),
          { success: "Pair added" },
        );
        if (!result?.ok) return;
        setFirst("");
        setSecond("");
        setLabel("");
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

function AddTeam({
  competitionId,
  teams,
}: {
  competitionId: string;
  teams: { id: string; name: string }[];
}) {
  const { run, pending } = useRun();
  if (!teams.length)
    return (
      <Empty>
        No team is left to add. Create teams on the participants page.
      </Empty>
    );
  return (
    <form
      className="flex items-end gap-3 rounded-lg border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const teamId = String(new FormData(event.currentTarget).get("team"));
        void run(() => addTeamAction({ competitionId, teamId }), {
          success: "Team added",
        });
      }}
    >
      <Field label="Team" className="flex-1">
        {(props) => (
          <Select {...props} name="team">
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Button type="submit" pending={pending}>
        Add team
      </Button>
    </form>
  );
}

/** Swaps two players of the first knockout round before anything is played. */
export function SwapPlayers({
  places,
}: {
  places: {
    entryId: string;
    name: string;
    matchId: string;
    version: number;
    side: "a" | "b";
  }[];
}) {
  const { run, pending } = useRun();
  const options = places.map((place) => (
    <option key={place.entryId} value={place.entryId}>
      {place.name}
    </option>
  ));
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const from = places.find((place) => place.entryId === data.get("one"))!;
        void run(
          () =>
            swapPlayersAction({
              matchId: from.matchId,
              version: from.version,
              side: from.side,
              entryId: String(data.get("two")),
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
          <Select {...props} name="two" defaultValue={places[1]?.entryId}>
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
