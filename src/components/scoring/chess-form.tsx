"use client";

import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { otherSide } from "@/sports";
import type { ChessRules, ChessScore } from "@/sports/chess";
import { Choice, type DuelFormProps } from "./parts";

export function ChessForm({
  value,
  onChange,
  rules,
  names,
  mustDecide,
}: DuelFormProps<ChessScore, ChessRules>) {
  const white = names[value.white];
  const black = names[otherSide(value.white)];
  const open = value.result === "draw" || value.result === "abandoned";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1">
          <dt className="flex items-center gap-2">
            <span className="size-4 rounded-[3px] bg-foreground" aria-hidden />
            White
          </dt>
          <dd className="font-semibold">{white}</dd>
          <dt className="flex items-center gap-2">
            <span
              className="size-4 rounded-[3px] border border-foreground"
              aria-hidden
            />
            Black
          </dt>
          <dd className="font-semibold">{black}</dd>
        </dl>
        <Button
          variant="secondary"
          onClick={() => onChange({ ...value, white: otherSide(value.white) })}
        >
          <ArrowLeftRight /> Swap colours
        </Button>
      </div>
      <Choice
        label="Result"
        value={value.result}
        onChange={(result) =>
          onChange({
            ...value,
            result,
            tiebreak:
              result === "draw" || result === "abandoned"
                ? value.tiebreak
                : null,
          })
        }
        options={[
          { value: "white", label: `White wins (${white})` },
          { value: "draw", label: "Draw" },
          { value: "black", label: `Black wins (${black})` },
          ...(rules.allowAbandoned
            ? [{ value: "abandoned" as const, label: "Abandoned" }]
            : []),
        ]}
      />
      {mustDecide && open && (
        <Choice
          label="Who won the tie-break game?"
          value={value.tiebreak}
          onChange={(tiebreak) => onChange({ ...value, tiebreak })}
          options={[
            { value: "a", label: names.a },
            { value: "b", label: names.b },
          ]}
        />
      )}
      <details
        className="rounded-lg border border-border p-4"
        open={Boolean(value.pgn || value.link)}
      >
        <summary className="font-semibold">Moves and link (optional)</summary>
        <div className="mt-4 space-y-4">
          <Field label="Moves in PGN">
            {(props) => (
              <Textarea
                {...props}
                rows={4}
                value={value.pgn}
                onChange={(event) =>
                  onChange({ ...value, pgn: event.target.value })
                }
              />
            )}
          </Field>
          <Field label="Link to the game" hint="Starts with https://">
            {(props) => (
              <Input
                {...props}
                type="url"
                value={value.link}
                onChange={(event) =>
                  onChange({ ...value, link: event.target.value.trim() })
                }
              />
            )}
          </Field>
        </div>
      </details>
    </div>
  );
}
