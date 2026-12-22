"use client";

import { Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import {
  addPoint,
  gamesWon,
  gameWinner,
  isDeuce,
  matchWinner,
  removePoint,
  type TableTennisRules,
  type TableTennisScore,
} from "@/sports/table-tennis";
import { SIDES, type DuelFormProps } from "./parts";

export function TableTennisForm({
  value,
  onChange,
  rules,
  names,
}: DuelFormProps<TableTennisScore, TableTennisRules>) {
  const won = gamesWon(value, rules);
  const winner = matchWinner(value, rules);
  const last = value.games.at(-1);
  const current = last && !gameWinner(last, rules) ? last : { a: 0, b: 0 };
  const number = value.games.length + (last && current === last ? 0 : 1);

  const setGame = (index: number, side: "a" | "b", text: string) => {
    const games = value.games.map((game) => ({ ...game }));
    while (games.length <= index) games.push({ a: 0, b: 0 });
    games[index]![side] = Math.min(99, Number(text.replace(/\D/g, "") || 0));
    while (games.length && games.at(-1)!.a + games.at(-1)!.b === 0) games.pop();
    onChange({ games });
  };
  // Every finished game, the one being played and the next one to fill in.
  const rows = Math.min(rules.bestOf, value.games.length + (winner ? 0 : 1));

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-3 text-muted-foreground" aria-live="polite">
          {winner
            ? `${names[winner]} has won the match.`
            : `Game ${number} of ${rules.bestOf}. ${isDeuce(current, rules) ? "Deuce, two clear points win." : "Tap a side to add a point."}`}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {SIDES.map((side) => (
            <div key={side} className="grid min-w-0 grid-cols-1 gap-2">
              <button
                type="button"
                disabled={winner !== null}
                onClick={() => onChange(addPoint(value, side, rules))}
                aria-label={`Point for ${names[side]}`}
                className="grid min-h-44 touch-manipulation content-between rounded-lg border border-input bg-secondary p-4 text-left hover:border-foreground active:bg-primary active:text-primary-foreground disabled:opacity-60"
              >
                <span className="line-clamp-2 leading-tight font-semibold">
                  {names[side]}
                </span>
                <span className="text-center score text-7xl sm:text-8xl">
                  {winner && last ? last[side] : current[side]}
                </span>
                <span className="text-sm opacity-80">
                  Games <span className="score text-lg">{won[side]}</span>
                </span>
              </button>
              <Button
                variant="secondary"
                className="px-2"
                onClick={() => onChange(removePoint(value, side))}
                disabled={!last || last[side] === 0}
                aria-label={`Take back a point from ${names[side]}`}
              >
                <Minus /> Take back
              </Button>
            </div>
          ))}
        </div>
      </div>
      <fieldset>
        <legend className="mb-2 font-semibold">Or type the games</legend>
        <div className="space-y-2">
          {Array.from({ length: rows }, (_, index) => {
            const game = value.games[index];
            const decided = game && gameWinner(game, rules);
            return (
              <div
                key={index}
                className="grid max-w-76 grid-cols-[4rem_minmax(0,5rem)_auto_minmax(0,5rem)] items-center gap-3"
              >
                <span className="text-sm text-muted-foreground">
                  Game {index + 1}
                </span>
                {SIDES.map((side, position) => (
                  <span key={side} className="contents">
                    {position === 1 && <span aria-hidden>-</span>}
                    <Input
                      inputMode="numeric"
                      aria-label={`Game ${index + 1}, ${names[side]}`}
                      className={cn(
                        "h-12 text-center score text-xl",
                        decided === side && "border-primary text-champion",
                      )}
                      value={game?.[side] ?? ""}
                      onFocus={(event) => event.target.select()}
                      onChange={(event) =>
                        setGame(index, side, event.target.value)
                      }
                    />
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
