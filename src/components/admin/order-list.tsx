"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** An ordered list that works by touch, mouse and keyboard. */
export function OrderList({
  value,
  options,
  onChange,
  fixed = false,
  numbered = true,
  extra,
}: {
  /** Ids in their current order. */
  value: string[];
  options: { value: string; label: string }[];
  onChange: (value: string[]) => void;
  /** Every option always stays in the list. */
  fixed?: boolean;
  numbered?: boolean;
  extra?: (id: string) => ReactNode;
}) {
  const labels = new Map(options.map((item) => [item.value, item.label]));
  const move = (index: number, by: number) => {
    const next = [...value];
    [next[index], next[index + by]] = [next[index + by]!, next[index]!];
    onChange(next);
  };
  const rest = options.filter((item) => !value.includes(item.value));
  return (
    <div>
      <ol className="divide-y divide-border rounded-lg border border-border">
        {value.map((id, index) => (
          <li key={id} className="flex items-center gap-1 py-1 pr-1 pl-4">
            {numbered && (
              <span className="w-7 score text-muted-foreground">
                {index + 1}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate">{labels.get(id)}</span>
            {extra?.(id)}
            <Button
              variant="ghost"
              size="icon"
              disabled={index === 0}
              aria-label={`Move ${labels.get(id)} up`}
              onClick={() => move(index, -1)}
            >
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={index === value.length - 1}
              aria-label={`Move ${labels.get(id)} down`}
              onClick={() => move(index, 1)}
            >
              <ArrowDown />
            </Button>
            {!fixed && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${labels.get(id)}`}
                onClick={() => onChange(value.filter((item) => item !== id))}
              >
                <X />
              </Button>
            )}
          </li>
        ))}
      </ol>
      {!fixed && rest.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {rest.map((item) => (
            <Button
              key={item.value}
              variant="secondary"
              onClick={() => onChange([...value, item.value])}
            >
              <Plus aria-hidden /> {item.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
