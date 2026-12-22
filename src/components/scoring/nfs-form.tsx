"use client";

import { useState } from "react";
import { Field, Input, Select } from "@/components/ui/field";
import {
  formatTime,
  parseTime,
  type NfsRules,
  type NfsRun,
  type NfsScore,
} from "@/sports/nfs";
import { SIDES, type DuelFormProps } from "./parts";

/** A time typed as 1:42.310 or 42.3. What cannot be read stays visible. */
function TimeInput({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  hint?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value ? formatTime(value) : "");
  const wrong = shown.trim() !== "" && parseTime(shown) === null;
  return (
    <Field
      label={label}
      hint={hint}
      error={wrong ? "Write it like 1:42.310" : undefined}
    >
      {(props) => (
        <Input
          {...props}
          className="h-12 score text-xl"
          inputMode="text"
          autoComplete="off"
          placeholder="0:00.000"
          value={shown}
          onChange={(event) => {
            setText(event.target.value);
            const time = parseTime(event.target.value);
            if (time !== null || !event.target.value.trim())
              onChange(time || null);
          }}
          onBlur={() => !wrong && setText(null)}
        />
      )}
    </Field>
  );
}

export function RunFields({
  run,
  onChange,
}: {
  run: NfsRun;
  onChange: (run: NfsRun) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 @md:grid-cols-3 @2xl:grid-cols-[1.1fr_1.4fr_0.9fr_1.1fr_1.5fr]">
      <TimeInput
        label="Race time"
        value={run.timeMs}
        onChange={(timeMs) =>
          onChange({
            ...run,
            timeMs,
            // A time means the driver finished, unless someone said otherwise.
            status: run.status ?? (timeMs ? "finished" : null),
          })
        }
      />
      <Field label="Outcome">
        {(props) => (
          <Select
            {...props}
            value={run.status ?? ""}
            onChange={(event) =>
              onChange({
                ...run,
                status: (event.target.value || null) as NfsRun["status"],
              })
            }
          >
            <option value="">No result</option>
            <option value="finished">Finished</option>
            <option value="dnf">Did not finish</option>
            <option value="dns">Did not start</option>
            <option value="dsq">Disqualified</option>
          </Select>
        )}
      </Field>
      <Field label="Penalty (sec)">
        {(props) => (
          <Input
            {...props}
            type="number"
            min={0}
            max={600}
            step="0.5"
            value={run.penaltyMs ? run.penaltyMs / 1000 : ""}
            onChange={(event) =>
              onChange({
                ...run,
                penaltyMs: Math.round(Number(event.target.value || 0) * 1000),
              })
            }
          />
        )}
      </Field>
      <TimeInput
        label="Best lap"
        value={run.bestLapMs}
        onChange={(bestLapMs) => onChange({ ...run, bestLapMs })}
      />
      <Field label="Car" className="col-span-2 @2xl:col-span-1">
        {(props) => (
          <Input
            {...props}
            maxLength={60}
            value={run.vehicle}
            onChange={(event) =>
              onChange({ ...run, vehicle: event.target.value })
            }
          />
        )}
      </Field>
    </div>
  );
}

export function NfsForm({
  value,
  onChange,
  names,
}: DuelFormProps<NfsScore, NfsRules>) {
  return (
    <div className="space-y-6">
      {SIDES.map((side) => (
        <fieldset key={side}>
          <legend className="mb-2 text-lg font-semibold">{names[side]}</legend>
          <RunFields
            run={value[side]}
            onChange={(run) => onChange({ ...value, [side]: run })}
          />
        </fieldset>
      ))}
    </div>
  );
}
