"use client";

import { useState, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { joinClock, splitClock } from "@/lib/time";
import { Input, Select } from "./field";

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);

/**
 * A day and a time with AM and PM. The browser's own field follows the language
 * of the computer and shows 24 hours on many of them. Its value looks the same
 * as there, "2026-12-30T14:05", and is empty while no day is chosen.
 */
export function DateTimeInput({
  id,
  value,
  onChange,
  label,
  className,
  disabled,
  required,
  ...props
}: Omit<ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: string;
  onChange: (value: string) => void;
  /** Said by screen readers in front of every part. */
  label: string;
}) {
  // Kept here as well, so that a time can be chosen before the day.
  const [early, setEarly] = useState("10:00");
  const [day = "", time = early] = value.split("T");
  const { hour, minute, half } = splitClock(time);
  const change = (next: { day?: string; clock?: string }) => {
    const to = { day, clock: time, ...next };
    setEarly(to.clock);
    onChange(to.day && `${to.day}T${to.clock}`);
  };
  const part =
    "min-w-0 flex-1 [&>select]:pr-6 [&>select]:pl-2.5 [&>svg]:right-1";
  return (
    <div
      role="group"
      // With an id there is a visible label already, and it names the day.
      aria-label={id ? `${label}, day and time` : label}
      className={cn("flex flex-wrap gap-2", className)}
    >
      <Input
        {...props}
        id={id}
        type="date"
        aria-label={id ? undefined : `${label}, day`}
        className="min-w-40 flex-[3_1_10rem]"
        disabled={disabled}
        required={required}
        value={day}
        onChange={(event) => change({ day: event.target.value })}
      />
      <span className="flex flex-[4_1_12rem] gap-1.5">
        <Select
          aria-label={`${label}, hour`}
          className={part}
          disabled={disabled}
          value={hour}
          onChange={(event) =>
            change({
              clock: joinClock({ hour: +event.target.value, minute, half }),
            })
          }
        >
          {HOURS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </Select>
        <Select
          aria-label={`${label}, minutes`}
          className={part}
          disabled={disabled}
          value={minute}
          onChange={(event) =>
            change({
              clock: joinClock({ hour, minute: event.target.value, half }),
            })
          }
        >
          {MINUTES.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </Select>
        <Select
          aria-label={`${label}, AM or PM`}
          className={cn(part, "flex-[1.3]")}
          disabled={disabled}
          value={half}
          onChange={(event) =>
            change({
              clock: joinClock({
                hour,
                minute,
                half: event.target.value as "AM" | "PM",
              }),
            })
          }
        >
          <option>AM</option>
          <option>PM</option>
        </Select>
      </span>
    </div>
  );
}
