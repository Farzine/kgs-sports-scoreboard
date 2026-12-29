"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ComponentProps, type ReactNode } from "react";
import {
  Controller,
  get,
  useForm,
  useWatch,
  type FieldError,
  type Path,
  type RegisterOptions,
  type Resolver,
} from "react-hook-form";
import { z } from "zod";
import {
  createCompetitionAction,
  updateCompetitionAction,
} from "@/app/admin/actions";
import { Emblem } from "@/components/brand/emblem";
import { Button } from "@/components/ui/button";
import { DateTimeInput } from "@/components/ui/date-time";
import {
  Checkbox,
  Field,
  Input,
  Select,
  Textarea,
} from "@/components/ui/field";
import { ENTRY_KIND_LABELS } from "@/lib/constants";
import { competitionFields } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import {
  FORMAT_LABELS,
  sports,
  type Format,
  type Sport,
  type Tiebreaker,
} from "@/sports";
import {
  defaultStructure,
  groupPlan,
  type Structure,
} from "@/tournament/types";
import { OrderList } from "./order-list";
import { useRun } from "./run";

const FORMAT_HELP: Record<Format, string> = {
  groups_knockout: "Small leagues first, then the best of each group play on.",
  knockout: "One bracket from the first round to the final.",
  round_robin: "Everyone meets everyone. The table decides.",
  swiss: "A set number of rounds against people with a similar score.",
  rounds:
    "Everyone is ranked on their own result. Use it for time trials, heats and eliminations.",
};

const TIEBREAK_LABELS: Record<Tiebreaker, string> = {
  difference: "Difference",
  scored: "Most scored",
  minorDifference: "Point difference",
  wins: "Most wins",
  headToHead: "Result between them",
  buchholz: "Buchholz (points of opponents)",
  sonnebornBerger: "Sonneborn-Berger (points of beaten opponents)",
};

interface Values {
  name: string;
  description: string;
  venue: string;
  startsAt: string;
  matchMinutes: number;
  format: Format;
  entryKind: "solo" | "pair" | "team";
  allowRepeatEntries: boolean;
  rules: Record<string, unknown>;
  structure: Omit<Structure, "cut"> & {
    /** Holds the settings of every mode. Saving keeps those of the chosen one. */
    cut: {
      mode: Structure["cut"]["mode"];
      value?: number;
      groups?: number[];
      size?: number;
      through?: number;
    };
  };
}

export type CompetitionValues = Values & { id: string };

export function NewCompetition({
  eventId,
  offered,
}: {
  eventId: string;
  offered: Sport[];
}) {
  const [sport, setSport] = useState(offered[0]!);
  return (
    <>
      <fieldset className="mb-8">
        <legend className="mb-2 text-sm font-semibold">Sport</legend>
        <div className="flex flex-wrap gap-2">
          {offered.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === sport}
              onClick={() => setSport(item)}
              className="flex min-h-14 items-center gap-3 rounded-md border border-input px-4 font-semibold hover:border-foreground aria-pressed:border-primary aria-pressed:bg-secondary"
            >
              <Emblem sport={item} className="size-8" />
              {sports[item].name}
            </button>
          ))}
        </div>
      </fieldset>
      <CompetitionForm key={sport} sport={sport} eventId={eventId} />
    </>
  );
}

export function CompetitionForm({
  sport,
  eventId,
  competition,
  locks,
}: {
  sport: Sport;
  /** For a new competition. */
  eventId?: string;
  competition?: CompetitionValues;
  locks?: { draw: boolean; started: boolean; entries: boolean };
}) {
  const engine = sports[sport];
  const router = useRouter();
  const { run, pending } = useRun();
  const structure = defaultStructure(engine.points, [...engine.tiebreakers]);
  const form = useForm<Values>({
    // The rules differ by sport, so the schema is put together here.
    resolver: zodResolver(
      z.object({ ...competitionFields, rules: engine.rulesSchema }),
    ) as unknown as Resolver<Values>,
    defaultValues: competition
      ? {
          ...competition,
          structure: {
            ...competition.structure,
            cut: {
              value: 50,
              ...engine.groupRounds,
              ...competition.structure.cut,
            },
          },
        }
      : {
          name: engine.name,
          description: "",
          venue: "",
          startsAt: "",
          matchMinutes: 15,
          format: engine.formats[0],
          entryKind: "solo",
          allowRepeatEntries: false,
          rules: engine.defaultRules,
          structure: engine.startsInGroups
            ? {
                ...structure,
                cut: { value: 50, ...engine.groupRounds, mode: "groups" },
                // Exactly the best of each group go on.
                cutTies: "decider",
              }
            : structure,
        },
  });
  const [format, autoGroups, elimination, cut, scoring] = useWatch({
    control: form.control,
    name: [
      "format",
      "structure.autoGroups",
      "structure.elimination",
      "structure.cut",
      "rules.scoring",
    ],
  });

  const cutMode = cut.mode;
  const tools: Tools = {
    register: form.register,
    error: (name) =>
      (get(form.formState.errors, name) as FieldError | undefined)?.message,
  };
  const knockout = format === "groups_knockout" || format === "knockout";
  const league = ["groups_knockout", "round_robin", "swiss"].includes(format);

  return (
    <form
      noValidate
      className="space-y-8"
      onSubmit={form.handleSubmit(async (values) => {
        const input = values as Values & { structure: Structure };
        if (competition) {
          await run(
            () =>
              updateCompetitionAction({
                ...input,
                competitionId: competition.id,
              }),
            { success: "Settings saved" },
          );
          return;
        }
        const result = await run(
          () => createCompetitionAction({ ...input, sport, eventId: eventId! }),
          { success: `${values.name} was created` },
        );
        if (result?.ok) router.push(`/admin/competitions/${result.data.id}`);
      })}
    >
      <Group title="Basics">
        <Text {...tools} name="name" label="Name" />
        <Text
          {...tools}
          name="venue"
          label="Where it is played"
          hint="Name every table, with commas between them: Table 1, Table 2. That many matches run side by side."
        />
        <Field
          label="Start"
          hint="In the timezone of the event. Empty means 10:00 AM on its day."
          error={tools.error("startsAt")}
        >
          {(props) => (
            <Controller
              control={form.control}
              name="startsAt"
              render={({ field }) => (
                <DateTimeInput
                  {...props}
                  label="Start"
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          )}
        </Field>
        <Num
          {...tools}
          name="matchMinutes"
          label="Minutes per match"
          hint="The draw plans every match with this. Changing the start, minutes or place plans them again until play starts."
          min={1}
          max={480}
        />
        <Field
          label="Description (optional)"
          error={tools.error("description")}
          className="sm:col-span-2"
        >
          {(props) => (
            <Textarea {...props} {...form.register("description")} rows={2} />
          )}
        </Field>
      </Group>

      <Group
        title="Format"
        locked={
          locks?.draw &&
          "The draw is based on this. Clear the draw to change it."
        }
      >
        <Pick
          {...tools}
          name="format"
          label="Format"
          hint={FORMAT_HELP[format]}
        >
          {engine.formats.map((item) => (
            <option key={item} value={item}>
              {FORMAT_LABELS[item]}
            </option>
          ))}
        </Pick>
        {format === "groups_knockout" && (
          <>
            <Tick
              {...tools}
              name="structure.autoGroups"
              label="Choose the number of groups by the number of entries"
            />
            {!autoGroups && (
              <Num
                {...tools}
                name="structure.groupCount"
                label="Groups"
                min={1}
                max={16}
              />
            )}
            <Num
              {...tools}
              name="structure.qualifiersPerGroup"
              label="Places that go through per group"
              min={1}
              max={8}
            />
          </>
        )}
        {format === "swiss" && (
          <Num
            {...tools}
            name="structure.swissRounds"
            label="Rounds"
            min={1}
            max={15}
          />
        )}
        {(format === "groups_knockout" || format === "round_robin") && (
          <Tick
            {...tools}
            name="structure.doubleRound"
            label="Everyone meets twice"
          />
        )}
        {knockout && engine.doubleElimination && (
          <Pick
            {...tools}
            name="structure.elimination"
            label="Knockout type"
            hint={
              elimination === "double"
                ? "A first loss moves a player to the lower bracket, a second one puts them out. In the final, the player from the lower bracket has to win twice."
                : "One loss and a player is out."
            }
          >
            <option value="single">Single elimination</option>
            <option value="double">Double elimination</option>
          </Pick>
        )}
        {knockout && elimination === "single" && (
          <Tick
            {...tools}
            name="structure.thirdPlace"
            label="Play a match for third place"
          />
        )}
        {format === "rounds" && (
          <>
            <Pick
              {...tools}
              name="structure.cut.mode"
              label="Who goes to the next round"
            >
              {engine.groupRounds && (
                <option value="groups">The best of each group</option>
              )}
              <option value="none">Nobody, there is one round</option>
              <option value="percent">A share of the round</option>
              <option value="count">A fixed number</option>
            </Pick>
            {cutMode === "groups" && (
              <>
                <Num
                  {...tools}
                  name="structure.cut.size"
                  label="Most players in a group"
                  hint="In round 1. Later groups are as big as the results make them."
                  min={(cut.through || 1) + 1}
                  max={100}
                />
                <Num
                  {...tools}
                  name="structure.cut.through"
                  label="Places that go through per group"
                  min={1}
                  max={50}
                />
                <Controller
                  control={form.control}
                  name="structure.cut.groups"
                  render={({ field }) => (
                    <RoundGroups
                      groups={field.value!}
                      size={cut.size!}
                      through={cut.through!}
                      onChange={field.onChange}
                    />
                  )}
                />
              </>
            )}
            {(cutMode === "percent" || cutMode === "count") && (
              <>
                <Num
                  {...tools}
                  name="structure.cut.value"
                  label={
                    cutMode === "percent"
                      ? "Share that goes through (%)"
                      : "Number that goes through"
                  }
                  min={1}
                  max={cutMode === "percent" ? 99 : 500}
                />
                <Num
                  {...tools}
                  name="structure.finalSize"
                  label="Size of the final"
                  hint="Once this many or fewer are left, that round decides the winner."
                  min={2}
                  max={100}
                />
              </>
            )}
            {cutMode !== "none" && (
              <Pick
                {...tools}
                name="structure.cutTies"
                label="Level on the last place"
              >
                <option value="include">Everyone who is level goes on</option>
                <option value="decider">I decide, after a decider</option>
              </Pick>
            )}
            {cutMode !== "groups" && (
              <Num
                {...tools}
                name="structure.heatSize"
                label="People per heat"
                hint="0 means everyone plays together."
                min={0}
                max={100}
              />
            )}
            <Num
              {...tools}
              name="structure.runs"
              label="Runs per round"
              min={1}
              max={10}
            />
          </>
        )}
        {league && (
          <>
            <div className="grid grid-cols-3 gap-3 sm:col-span-2 sm:max-w-md">
              <Num
                {...tools}
                name="structure.points.win"
                label="Win"
                min={0}
                max={10}
                step={0.5}
              />
              <Num
                {...tools}
                name="structure.points.draw"
                label="Draw"
                min={0}
                max={10}
                step={0.5}
              />
              <Num
                {...tools}
                name="structure.points.loss"
                label="Loss"
                min={0}
                max={10}
                step={0.5}
              />
            </div>
            <div className="sm:col-span-2">
              <p className="mb-2 text-sm font-semibold">
                Order when points are level
              </p>
              <Controller
                control={form.control}
                name="structure.tiebreakers"
                render={({ field }) => (
                  <OrderList
                    value={field.value}
                    onChange={field.onChange}
                    options={engine.tiebreakers.map((value) => ({
                      value,
                      label: TIEBREAK_LABELS[value],
                    }))}
                  />
                )}
              />
            </div>
          </>
        )}
      </Group>

      <Group
        title="Scoring"
        locked={
          locks?.started && "Scoring cannot change once a match has started."
        }
      >
        <Rules sport={sport} format={format} scoring={scoring} {...tools} />
      </Group>

      <Group
        title="Entries"
        locked={locks?.entries && "Remove the entries to change who can enter."}
      >
        <Pick {...tools} name="entryKind" label="Who enters">
          {Object.entries(ENTRY_KIND_LABELS)
            .filter(([kind]) => format !== "rounds" || kind === "solo")
            .map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
        </Pick>
      </Group>
      <Checkbox
        label="The same person may enter more than once"
        {...form.register("allowRepeatEntries")}
      />

      <Button type="submit" size="lg" pending={pending}>
        {competition ? "Save settings" : "Create competition"}
      </Button>
    </form>
  );
}

interface Tools {
  register: ReturnType<typeof useForm<Values>>["register"];
  error: (name: string) => string | undefined;
}
type Named = Tools & { name: string; label: string; hint?: string };

const bind = (
  { register, name }: Named,
  options?: RegisterOptions<Values, Path<Values>>,
) => register(name as Path<Values>, options);

function Text({ hint, ...tools }: Named) {
  return (
    <Field label={tools.label} hint={hint} error={tools.error(tools.name)}>
      {(props) => <Input {...props} {...bind({ ...tools })} />}
    </Field>
  );
}

function Num({
  hint,
  register,
  error,
  name,
  label,
  ...rest
}: Named & Pick<ComponentProps<"input">, "min" | "max" | "step">) {
  const wrong = error(name);
  return (
    <Field
      label={label}
      hint={hint}
      error={wrong && `Enter a number from ${rest.min} to ${rest.max}.`}
    >
      {(props) => (
        <Input
          {...props}
          {...bind({ register, error, name, label }, { valueAsNumber: true })}
          {...rest}
          type="number"
          inputMode={rest.step ? "decimal" : "numeric"}
        />
      )}
    </Field>
  );
}

function Pick({
  hint,
  numeric = false,
  children,
  ...tools
}: Named & { numeric?: boolean; children: ReactNode }) {
  return (
    <Field label={tools.label} hint={hint} error={tools.error(tools.name)}>
      {(props) => (
        <Select {...props} {...bind(tools, { valueAsNumber: numeric })}>
          {children}
        </Select>
      )}
    </Field>
  );
}

function Tick({ hint, ...tools }: Named) {
  return (
    <Checkbox
      label={tools.label}
      hint={hint}
      className="self-end"
      {...bind(tools)}
    />
  );
}

function Group({
  title,
  locked,
  children,
}: {
  title: string;
  locked?: string | false;
  children: ReactNode;
}) {
  return (
    <fieldset
      disabled={Boolean(locked)}
      className="min-w-0 rounded-lg border border-border bg-card p-4 sm:p-6"
    >
      <legend className="float-left mb-4 w-full text-xl font-bold">
        {title}
        {locked && (
          <span className="mt-1 block text-sm font-normal text-muted-foreground">
            {locked}
          </span>
        )}
      </legend>
      <div className="clear-both grid grid-cols-1 gap-5 sm:grid-cols-2">
        {children}
      </div>
    </fieldset>
  );
}

const MOST_ROUNDS = 5;

/** How many groups each round has, and who that leaves for the next one. */
function RoundGroups({
  groups,
  size,
  through,
  onChange,
}: {
  groups: number[];
  size: number;
  through: number;
  onChange: (groups: number[]) => void;
}) {
  const plan = groupPlan({ groups, size, through });
  const finalists = groups.at(-1)! * through;
  const room = Math.floor(finalists / (through + 1));
  return (
    <div className="sm:col-span-2">
      <p className="mb-2 text-sm font-semibold">Groups in each round</p>
      <ol className="divide-y divide-border rounded-md border border-border">
        {plan.map(({ count, players, most }, index) => {
          const [fewest, biggest] = [
            Math.floor(players / count),
            Math.ceil(players / count),
          ];
          const wrong = !(count >= 2 && count <= most);
          return (
            <li
              key={index}
              className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2"
            >
              <label
                htmlFor={`groups-${index}`}
                className="w-18 shrink-0 font-medium"
              >
                Round {index + 1}
              </label>
              <Input
                id={`groups-${index}`}
                type="number"
                inputMode="numeric"
                className="w-18 shrink-0"
                min={2}
                max={most}
                aria-invalid={wrong}
                aria-describedby={`groups-${index}-text`}
                value={Number.isNaN(count) ? "" : count}
                onChange={(event) =>
                  onChange(groups.with(index, event.target.valueAsNumber))
                }
              />
              <span
                id={`groups-${index}-text`}
                className={cn(
                  "min-w-0 flex-1 text-sm max-sm:order-last max-sm:basis-full",
                  wrong ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {!wrong
                  ? `${index ? "groups of" : "groups of up to"} ${fewest === biggest ? fewest : `${fewest} or ${biggest}`}, ${count * through} go through`
                  : most < 2
                    ? "Too few players are left. Remove this round."
                    : `Enter a number from 2 to ${most}.`}
              </span>
              {index > 0 && index === groups.length - 1 && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto"
                  aria-label={`Remove round ${index + 1}`}
                  onClick={() => onChange(groups.slice(0, -1))}
                >
                  <Trash2 />
                </Button>
              )}
            </li>
          );
        })}
        <li className="flex min-h-14 items-center gap-3 px-3 py-2">
          <span className="w-18 shrink-0 font-medium">Final</span>
          <span className="text-sm text-muted-foreground">
            {Number.isNaN(finalists)
              ? "Everyone who is left"
              : `${finalists} players`}
          </span>
        </li>
      </ol>
      <Button
        variant="secondary"
        className="mt-3"
        disabled={groups.length >= MOST_ROUNDS || !(room >= 2)}
        onClick={() => onChange([...groups, room])}
      >
        <Plus aria-hidden /> Add a round before the final
      </Button>
    </div>
  );
}

const bestOf = (values: number[], noun: string) =>
  values.map((value) => (
    <option key={value} value={value}>
      {value === 1 ? `One ${noun}` : `Best of ${value}`}
    </option>
  ));

/** The settings that only this sport has. */
function Rules({
  sport,
  format,
  scoring,
  ...tools
}: Tools & { sport: Sport; format: Format; scoring: unknown }) {
  const knockout = format === "knockout" || format === "groups_knockout";
  switch (sport) {
    case "fifa":
      return (
        <>
          <Num
            {...tools}
            name="rules.halfMinutes"
            label="Minutes per half"
            min={2}
            max={45}
          />
          {knockout && (
            <div>
              <Tick
                {...tools}
                name="rules.extraTime"
                label="Extra time in the knockout"
              />
              <Tick
                {...tools}
                name="rules.penalties"
                label="Penalties in the knockout"
              />
            </div>
          )}
        </>
      );
    case "chess":
      return (
        <>
          <Text
            {...tools}
            name="rules.timeControl"
            label="Time control"
            hint="Shown to spectators, for example 10 min + 5 sec."
          />
          <Tick
            {...tools}
            name="rules.allowAbandoned"
            label="Games can be recorded as abandoned"
          />
        </>
      );
    case "table-tennis":
      return (
        <>
          <Pick {...tools} name="rules.bestOf" label="Match length" numeric>
            {bestOf([1, 3, 5, 7], "game")}
          </Pick>
          <Num
            {...tools}
            name="rules.pointsToWin"
            label="Points to win a game"
            min={5}
            max={21}
          />
          <Pick {...tools} name="rules.winBy" label="Lead needed" numeric>
            <option value={2}>Two points (deuce)</option>
            <option value={1}>One point</option>
          </Pick>
        </>
      );
    case "darts": {
      const x01 = format === "knockout" || scoring === "x01";
      return (
        <>
          {format === "rounds" && (
            <>
              <Pick {...tools} name="rules.scoring" label="Scoring">
                <option value="points">Highest total</option>
                <option value="x01">Count down to zero</option>
              </Pick>
              <Num
                {...tools}
                name="rules.turns"
                label="Turns each"
                hint="A turn is three darts."
                min={1}
                max={30}
              />
              <Tick
                {...tools}
                name="rules.countback"
                label="Level totals are split by the best turn"
              />
            </>
          )}
          {x01 && (
            <>
              <Pick {...tools} name="rules.start" label="Start from" numeric>
                <option value={301}>301</option>
                <option value={501}>501</option>
              </Pick>
              <Tick
                {...tools}
                name="rules.doubleOut"
                label="Finish on a double"
              />
            </>
          )}
          {format !== "rounds" && (
            <Pick
              {...tools}
              name="rules.bestOfLegs"
              label="Match length"
              numeric
            >
              {bestOf([1, 3, 5, 7], "leg")}
            </Pick>
          )}
        </>
      );
    }
    case "nfs":
      return (
        <>
          <Text {...tools} name="rules.track" label="Track" />
          <Num {...tools} name="rules.laps" label="Laps" min={1} max={99} />
          {format === "rounds" && (
            <>
              <Pick {...tools} name="rules.ranking" label="Rank drivers by">
                <option value="time">Time</option>
                <option value="points">Points for each heat</option>
              </Pick>
              <Pick {...tools} name="rules.aggregate" label="With several runs">
                <option value="best">The fastest run counts</option>
                <option value="total">All runs are added up</option>
              </Pick>
              <Field
                label="Points for 1st, 2nd, 3rd and so on"
                hint="Used when drivers are ranked by points."
                error={
                  tools.error("rules.pointsTable")
                    ? "Enter whole numbers with commas between them."
                    : undefined
                }
                className="sm:col-span-2"
              >
                {(props) => (
                  <Input
                    {...props}
                    {...tools.register("rules.pointsTable", {
                      setValueAs: (value: unknown) =>
                        Array.isArray(value)
                          ? value
                          : String(value)
                              .split(/[\s,]+/)
                              .filter(Boolean)
                              .map(Number),
                    })}
                  />
                )}
              </Field>
            </>
          )}
        </>
      );
  }
}
