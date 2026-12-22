"use client";

import { Undo2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import {
  addVisit,
  dartsMatchWinner,
  legsWon,
  legWinner,
  playX01,
  removeVisit,
  type DartsRules,
  type DartsScore,
} from "@/sports/darts";
import type { Side } from "@/sports";
import { SIDES, type DuelFormProps } from "./parts";

const COMMON = [26, 41, 45, 60, 81, 85, 100, 140, 180];

export function DartsForm({
  value,
  onChange,
  rules,
  names,
}: DuelFormProps<DartsScore, DartsRules>) {
  const [typed, setTyped] = useState("");
  const [starter, setStarter] = useState<Side>("a");
  const winner = dartsMatchWinner(value, rules);
  const won = legsWon(value, rules);
  const last = value.legs.at(-1);
  const leg = last && !legWinner(last, rules) ? last : { a: [], b: [] };
  const number = value.legs.length + (leg === last ? 0 : 1);

  // Whoever has thrown less is next. At the start the scorekeeper chooses.
  const opener =
    leg.a.length > leg.b.length
      ? "a"
      : leg.b.length > leg.a.length
        ? "b"
        : null;
  const turn: Side = opener ? (opener === "a" ? "b" : "a") : starter;
  const { remaining } = playX01(leg[turn], rules);

  const enter = (scored: number) => {
    onChange(addVisit(value, turn, scored, rules));
    setTyped("");
    // The same player opens every turn of a leg.
    if (opener) setStarter(opener);
  };
  // Who threw last, for taking a turn back.
  const lastSide: Side =
    (last && legWinner(last, rules)) ?? opener ?? (starter === "a" ? "b" : "a");

  return (
    <div className="space-y-5">
      <p className="text-muted-foreground" aria-live="polite">
        {winner
          ? `${names[winner]} has won the match.`
          : `Leg ${number} of ${rules.bestOfLegs}. ${names[turn]} to throw.`}
      </p>
      <div className="grid grid-cols-2 gap-3">
        {SIDES.map((side) => {
          const thrown = (winner ? last! : leg)[side];
          return (
            <button
              key={side}
              type="button"
              aria-pressed={!winner && turn === side}
              disabled={winner !== null || opener !== null}
              onClick={() => setStarter(side)}
              className="rounded-lg border border-input p-4 text-left aria-pressed:border-primary aria-pressed:bg-secondary"
            >
              <span className="line-clamp-1 font-semibold">{names[side]}</span>
              <span className="my-3 block score text-6xl">
                {playX01(thrown, rules).remaining}
              </span>
              <span className="block text-sm text-muted-foreground">
                Legs{" "}
                <span className="score text-lg text-foreground">
                  {won[side]}
                </span>
              </span>
              <span className="mt-1 block min-h-6 truncate text-sm text-muted-foreground">
                {thrown.slice(-6).join(", ")}
              </span>
            </button>
          );
        })}
      </div>
      {!winner && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (typed) enter(Number(typed));
          }}
        >
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {COMMON.map((scored) => (
              <Button
                key={scored}
                variant="secondary"
                size="lg"
                className="px-0 score text-xl"
                onClick={() => enter(scored)}
              >
                {scored}
              </Button>
            ))}
            {remaining <= 180 && (
              <Button
                size="lg"
                className="col-span-3 px-2 sm:col-span-1"
                onClick={() => enter(remaining)}
              >
                Out ({remaining})
              </Button>
            )}
          </div>
          <div className="flex items-end gap-2">
            <Field label="Score for three darts" className="flex-1">
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  className="h-14 score text-2xl"
                  value={typed}
                  onChange={(event) =>
                    setTyped(event.target.value.replace(/\D/g, "").slice(0, 3))
                  }
                />
              )}
            </Field>
            <Button type="submit" size="lg" disabled={!typed}>
              Add
            </Button>
          </div>
        </form>
      )}
      <Button
        variant="secondary"
        disabled={!last}
        onClick={() => onChange(removeVisit(value, lastSide))}
        className={cn(!last && "invisible")}
      >
        <Undo2 /> Take back the last turn
      </Button>
    </div>
  );
}
