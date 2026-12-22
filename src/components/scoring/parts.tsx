"use client";

import { Check, CircleAlert, LoaderCircle, Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DraftSnapshot } from "./draft";

export interface DuelFormProps<Score, Rules> {
  value: Score;
  onChange: (score: Score) => void;
  rules: Rules;
  names: { a: string; b: string };
  /** Knockout: there has to be a winner. */
  mustDecide: boolean;
}

export const SIDES = ["a", "b"] as const;

/** Says whether what is on screen has reached the server. */
export function SaveState({
  draft,
  compact = false,
}: {
  draft: Pick<DraftSnapshot<unknown>, "state" | "message">;
  compact?: boolean;
}) {
  const { state, message } = draft;
  const bad = state === "failed" || state === "stale" || Boolean(message);
  const text = bad
    ? message
    : state === "saved"
      ? "Saved"
      : state === "saving"
        ? "Saving"
        : "Not saved yet";
  const Icon = bad ? CircleAlert : state === "saved" ? Check : LoaderCircle;
  return (
    <span
      role={bad ? "alert" : "status"}
      className={cn(
        "flex items-center gap-2 text-sm",
        bad ? "text-destructive" : "text-muted-foreground",
      )}
    >
      <Icon
        aria-hidden
        className={cn("size-4 shrink-0", state === "saving" && "animate-spin")}
      />
      <span className={cn(compact && !bad && "sr-only")}>{text}</span>
    </span>
  );
}

/** A number changed with thumbs, not with a keyboard. */
export function Counter({
  label,
  value,
  onChange,
  max = 99,
  size = "lg",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  max?: number;
  size?: "md" | "lg";
}) {
  const large = size === "lg";
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-[auto_1fr_auto] items-center rounded-lg border border-border bg-background p-1.5"
    >
      <Button
        variant="ghost"
        className={large ? "size-14 px-0 text-2xl sm:size-16" : "size-12 px-0"}
        disabled={value <= 0}
        onClick={() => onChange(value - 1)}
        aria-label={`${label}: one less`}
      >
        <Minus />
      </Button>
      <output
        className={cn("text-center score", large ? "text-6xl" : "text-3xl")}
      >
        {value}
      </output>
      <Button
        className={large ? "size-14 px-0 text-2xl sm:size-16" : "size-12 px-0"}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        aria-label={`${label}: one more`}
      >
        <Plus />
      </Button>
    </div>
  );
}

/** A row of big buttons where one can be chosen. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className="min-h-14 rounded-md border border-input px-3 py-2 leading-tight font-semibold text-balance hover:border-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
