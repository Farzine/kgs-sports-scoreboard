"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Download, Upload, UserPlus, Users } from "lucide-react";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  createParticipantAction,
  createTeamAction,
  deleteParticipantAction,
  deleteTeamAction,
  importParticipantsAction,
  renameTeamAction,
  updateParticipantAction,
} from "@/app/admin/actions";
import { Empty } from "@/components/site/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { PARTICIPANT_STATUS_LABELS } from "@/lib/constants";
import { participantFields } from "@/lib/schemas";
import { plural } from "@/lib/utils";
import type { ParticipantRow, TeamRow } from "@/server/participants";
import { useRun } from "./run";

const schema = z.object(participantFields);
const TONE = {
  registered: "neutral",
  confirmed: "good",
  withdrawn: "bad",
} as const;

type Open =
  | { kind: "person"; person?: ParticipantRow }
  | { kind: "import" }
  | { kind: "teams" }
  | null;

export function ParticipantDesk({
  eventId,
  people,
  teams,
  departments,
  canManage,
  adding,
}: {
  eventId: string;
  /** Already filtered. */
  people: ParticipantRow[];
  teams: TeamRow[];
  departments: string[];
  canManage: boolean;
  adding: boolean;
}) {
  const [open, setOpen] = useState<Open>(
    adding && canManage ? { kind: "person" } : null,
  );
  const close = () => setOpen(null);
  const person = open?.kind === "person" ? open.person : undefined;
  return (
    <>
      {canManage && (
        <div className="mb-5 grid grid-cols-2 gap-3 max-sm:*:px-3 sm:flex">
          <Button onClick={() => setOpen({ kind: "person" })}>
            <UserPlus aria-hidden /> Add participant
          </Button>
          <Button
            variant="secondary"
            onClick={() => setOpen({ kind: "import" })}
          >
            <Upload aria-hidden /> Import CSV
          </Button>
          <Button asChild variant="secondary">
            <a href="/admin/participants/export" download>
              <Download aria-hidden /> Export CSV
            </a>
          </Button>
          <Button
            variant="secondary"
            onClick={() => setOpen({ kind: "teams" })}
          >
            <Users aria-hidden /> Teams
          </Button>
        </div>
      )}
      {!people.length && (
        <Empty>
          Nobody matches. Add people one by one, or import a CSV file with a
          name column.
        </Empty>
      )}
      {people.length > 0 && (
        <ul className="overflow-hidden rounded-lg border border-border bg-card">
          {people.map((row) => (
            <li
              key={row.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-t border-border px-4 py-3 first:border-t-0 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_6.5rem_auto] md:py-2.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                {row.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- any https host, so the optimiser cannot be used
                  <img
                    src={row.imageUrl}
                    alt=""
                    loading="lazy"
                    className="size-10 shrink-0 rounded-md object-cover"
                  />
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold">{row.name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {[row.department, row.team, row.email]
                      .filter(Boolean)
                      .join(", ") || "No department"}
                  </p>
                </div>
              </div>
              <p className="text-sm text-muted-foreground max-md:order-1">
                {row.competitions.map((item) => item.name).join(", ") ||
                  "No competitions yet"}
              </p>
              <span className="max-md:order-2 max-md:justify-self-end">
                <Badge tone={TONE[row.status]}>
                  {PARTICIPANT_STATUS_LABELS[row.status]}
                </Badge>
              </span>
              {canManage && (
                <Button
                  variant="ghost"
                  size="md"
                  aria-label={`Edit ${row.name}`}
                  onClick={() => setOpen({ kind: "person", person: row })}
                >
                  Edit
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={open?.kind === "person"}
        onOpenChange={close}
        title={person ? `Edit ${person.name}` : "Add participant"}
      >
        <PersonForm
          key={person?.id}
          eventId={eventId}
          person={person}
          teams={teams}
          departments={departments}
          close={close}
        />
      </Dialog>
      <Dialog
        open={open?.kind === "import"}
        onOpenChange={close}
        title="Import participants"
        description="The first line names the columns. Only name is required. The others are department, email, team and status. People who are already registered are skipped."
      >
        <ImportForm eventId={eventId} />
      </Dialog>
      <Dialog
        open={open?.kind === "teams"}
        onOpenChange={close}
        title="Teams"
        description="Teams can enter competitions that are played in teams. Choose the members in their own details."
      >
        <TeamList eventId={eventId} teams={teams} />
      </Dialog>
    </>
  );
}

function PersonForm({
  eventId,
  person,
  teams,
  departments,
  close,
}: {
  eventId: string;
  person?: ParticipantRow;
  teams: TeamRow[];
  departments: string[];
  close: () => void;
}) {
  const { run, pending } = useRun();
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: person?.name ?? "",
      department: person?.department ?? "",
      email: person?.email ?? "",
      imageUrl: person?.imageUrl ?? "",
      teamId: person?.teamId ?? null,
      status: person?.status ?? "registered",
    },
  });
  const { errors } = form.formState;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async (values) => {
        const result = await run<unknown>(
          () =>
            person
              ? updateParticipantAction({ ...values, participantId: person.id })
              : createParticipantAction({ ...values, eventId }),
          { success: person ? "Changes saved" : `${values.name} was added` },
        );
        if (!result?.ok) return;
        if (person) close();
        // Ready for the next person, who is often from the same department.
        else {
          form.reset({ ...values, name: "", email: "", imageUrl: "" });
          form.setFocus("name");
        }
      })}
    >
      <Field label="Name" error={errors.name?.message}>
        {(props) => (
          <Input {...props} {...form.register("name")} autoComplete="off" />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Department" error={errors.department?.message}>
          {(props) => (
            <>
              <Input
                {...props}
                {...form.register("department")}
                list="departments"
                autoComplete="off"
              />
              <datalist id="departments">
                {departments.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Team">
          {(props) => (
            <Select
              {...props}
              {...form.register("teamId", {
                setValueAs: (value) => value || null,
              })}
            >
              <option value="">No team</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field
        label="Email (optional)"
        hint="Only organisers can see it."
        error={errors.email?.message}
      >
        {(props) => (
          <Input
            {...props}
            {...form.register("email")}
            type="email"
            autoComplete="off"
          />
        )}
      </Field>
      <Field
        label="Link to a photo (optional)"
        error={errors.imageUrl?.message}
      >
        {(props) => (
          <Input {...props} {...form.register("imageUrl")} type="url" />
        )}
      </Field>
      <Field label="Registration">
        {(props) => (
          <Select {...props} {...form.register("status")}>
            {Object.entries(PARTICIPANT_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="flex flex-wrap justify-between gap-3 pt-2">
        {person ? (
          <Button
            variant="danger"
            disabled={pending}
            onClick={async () => {
              const result = await run(
                () => deleteParticipantAction({ participantId: person.id }),
                {
                  ask: {
                    title: `Delete ${person.name}?`,
                    body: "This works only for people who are in no competition. Otherwise set the registration to withdrawn.",
                    action: "Delete",
                    danger: true,
                  },
                  success: `${person.name} was deleted`,
                },
              );
              if (result?.ok) close();
            }}
          >
            Delete
          </Button>
        ) : (
          <Button variant="secondary" onClick={close}>
            Done
          </Button>
        )}
        <Button type="submit" pending={pending}>
          {person ? "Save changes" : "Add participant"}
        </Button>
      </div>
    </form>
  );
}

function ImportForm({ eventId }: { eventId: string }) {
  const { run, pending } = useRun();
  const file = useRef<HTMLInputElement>(null);
  const [outcome, setOutcome] = useState<{
    added: number;
    skipped: string[];
  } | null>(null);
  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const text = await file.current?.files?.[0]?.text();
        if (!text) return;
        const result = await run(() =>
          importParticipantsAction({ eventId, text }),
        );
        if (result?.ok) setOutcome(result.data);
      }}
    >
      <Field label="CSV file">
        {(props) => (
          <Input
            {...props}
            ref={file}
            type="file"
            accept=".csv,text/csv"
            required
            className="h-auto py-2 file:mr-3 file:h-8 file:rounded-sm file:bg-secondary file:px-3 file:text-sm file:font-semibold"
          />
        )}
      </Field>
      {outcome && (
        <div role="status" className="text-sm">
          <p className="font-semibold">
            {plural(outcome.added, "person", "people")} added
            {outcome.skipped.length > 0 &&
              `, ${plural(outcome.skipped.length, "line")} skipped`}
            .
          </p>
          <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-muted-foreground">
            {outcome.skipped.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      <Button type="submit" pending={pending} className="w-full">
        Import
      </Button>
    </form>
  );
}

function TeamList({ eventId, teams }: { eventId: string; teams: TeamRow[] }) {
  const { run, pending } = useRun();
  const [name, setName] = useState("");
  return (
    <div className="space-y-5">
      <form
        className="flex items-end gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const result = await run(() => createTeamAction({ eventId, name }), {
            success: `${name} was added`,
          });
          if (result?.ok) setName("");
        }}
      >
        <Field label="New team" className="flex-1">
          {(props) => (
            <Input
              {...props}
              value={name}
              required
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        <Button type="submit" pending={pending}>
          Add
        </Button>
      </form>
      <ul className="divide-y divide-border">
        {teams.map((team) => (
          <li key={team.id}>
            <form
              className="flex items-center gap-2 py-2"
              onSubmit={(event) => {
                event.preventDefault();
                const next = String(
                  new FormData(event.currentTarget).get("name"),
                );
                if (next !== team.name)
                  void run(
                    () => renameTeamAction({ teamId: team.id, name: next }),
                    { success: "Name saved" },
                  );
              }}
            >
              <Input
                name="name"
                defaultValue={team.name}
                aria-label={`Name of ${team.name}`}
                className="flex-1"
              />
              <span className="w-24 text-right text-sm text-muted-foreground">
                {plural(team.members, "member")}
              </span>
              <Button type="submit" variant="ghost" disabled={pending}>
                Save
              </Button>
              <Button
                variant="danger"
                disabled={pending}
                aria-label={`Delete ${team.name}`}
                onClick={() =>
                  run(() => deleteTeamAction({ teamId: team.id }), {
                    ask: {
                      title: `Delete ${team.name}?`,
                      body: "The members stay registered, without a team.",
                      action: "Delete team",
                      danger: true,
                    },
                    success: `${team.name} was deleted`,
                  })
                }
              >
                Delete
              </Button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
