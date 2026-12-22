import { Check, Trophy } from "lucide-react";
import type { Step } from "@/lib/progress";
import { cn } from "@/lib/utils";

const SAID = { done: "finished", now: "being played", next: "still to come" };

/** Where a competition stands: from the first round to the trophy. */
export function StepPath({
  steps,
  finished,
  className,
}: {
  steps: Step[];
  finished: boolean;
  className?: string;
}) {
  return (
    <ol
      aria-label="Progress"
      className={cn("flex flex-wrap items-center gap-y-2", className)}
    >
      {steps.map(({ name, state }) => (
        <li key={name} className="relative flex items-center">
          <span
            aria-current={state === "now" ? "step" : undefined}
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-sm font-semibold whitespace-nowrap lg:h-9 lg:px-3.5",
              state === "now"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input text-muted-foreground",
              state === "done" && "bg-secondary text-foreground",
            )}
          >
            {state === "done" && (
              <Check className="size-4 text-primary" aria-hidden />
            )}
            {name}
            <span className="sr-only">, {SAID[state]}</span>
          </span>
          <span
            aria-hidden
            className={cn(
              "h-0.5 w-2 lg:w-5",
              state === "done" ? "bg-primary" : "bg-input",
            )}
          />
        </li>
      ))}
      <li
        className={cn(
          "relative flex size-8 shrink-0 items-center justify-center rounded-full border lg:size-9",
          finished
            ? "border-gold bg-gold text-background"
            : "border-input text-muted-foreground",
        )}
      >
        <Trophy className="size-4.5" aria-hidden />
        <span className="sr-only">
          Champion, {finished ? "decided" : "still open"}
        </span>
      </li>
    </ol>
  );
}

/** The same in a small space: one bar per step. */
export function StepBars({ steps }: { steps: Step[] }) {
  return (
    <span className="flex gap-1" aria-hidden>
      {steps.map(({ name, state }) => (
        <span
          key={name}
          className={cn(
            "h-1.5 flex-1 rounded-full",
            state === "next" ? "bg-input/50" : "bg-sport",
            state === "now" && "animate-live",
          )}
        />
      ))}
    </span>
  );
}
