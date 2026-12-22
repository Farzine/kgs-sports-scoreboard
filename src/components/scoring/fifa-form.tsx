"use client";

import { Checkbox } from "@/components/ui/field";
import { fifaTotal, type FifaRules, type FifaScore } from "@/sports/fifa";
import { Counter, SIDES, type DuelFormProps } from "./parts";

export function FifaForm({
  value,
  onChange,
  rules,
  names,
  mustDecide,
}: DuelFormProps<FifaScore, FifaRules>) {
  const level = (pair: { a: number; b: number }) => pair.a === pair.b;
  const update = (next: FifaScore) => {
    // Extra time and penalties only exist while the score before them is level.
    if (next.extra && !level(next.goals)) next = { ...next, extra: null };
    if (next.pens && !level(fifaTotal(next))) next = { ...next, pens: null };
    onChange(next);
  };
  const phase = (
    title: string,
    key: "goals" | "extra" | "pens",
    size: "md" | "lg",
  ) => (
    <fieldset>
      <legend className={size === "lg" ? "sr-only" : "mb-2 font-semibold"}>
        {title}
      </legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {SIDES.map((side) => (
          <div key={side} className="min-w-0">
            <p className="mb-2 truncate font-semibold">{names[side]}</p>
            <Counter
              label={`${title}, ${names[side]}`}
              size={size}
              value={value[key]?.[side] ?? 0}
              onChange={(count) =>
                update({
                  ...value,
                  [key]: { ...(value[key] ?? { a: 0, b: 0 }), [side]: count },
                })
              }
            />
          </div>
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className="space-y-6">
      {phase("Goals", "goals", "lg")}
      {mustDecide && level(value.goals) && rules.extraTime && (
        <Checkbox
          label="Extra time was played"
          checked={value.extra !== null}
          onChange={(event) =>
            update({
              ...value,
              extra: event.target.checked ? { a: 0, b: 0 } : null,
              pens: null,
            })
          }
        />
      )}
      {value.extra && phase("Goals in extra time", "extra", "md")}
      {mustDecide &&
        rules.penalties &&
        level(fifaTotal(value)) &&
        (!rules.extraTime || value.extra) && (
          <Checkbox
            label="Decided on penalties"
            checked={value.pens !== null}
            onChange={(event) =>
              update({
                ...value,
                pens: event.target.checked ? { a: 0, b: 0 } : null,
              })
            }
          />
        )}
      {value.pens && phase("Penalties scored", "pens", "md")}
    </div>
  );
}
