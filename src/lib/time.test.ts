import { expect, it } from "vitest";
import {
  formatClock,
  formatDateTime,
  formatDay,
  fromLocalInput,
  isTimeZone,
  joinClock,
  sayClock,
  splitClock,
  toLocalInput,
} from "./time";

it("reads a wall clock time in the event's timezone", () => {
  expect(fromLocalInput("2026-12-30T14:05", "Asia/Dhaka")?.toISOString()).toBe(
    "2026-12-30T08:05:00.000Z",
  );
});

it.each(["Asia/Dhaka", "Europe/Amsterdam", "America/New_York", "UTC"])(
  "round-trips in %s, also around clock changes",
  (zone) => {
    for (const value of [
      "2026-03-29T03:30",
      "2026-10-25T04:00",
      "2026-03-08T03:15",
      "2026-12-31T23:59",
    ])
      expect(toLocalInput(fromLocalInput(value, zone), zone)).toBe(value);
  },
);

it("rejects anything that is not a date and time", () => {
  expect(fromLocalInput("tomorrow", "UTC")).toBeNull();
  expect(fromLocalInput("2026-13-45T00:00", "UTC")).toBeNull();
  expect(isTimeZone("Mars/Base")).toBe(false);
});

it("writes a day without shifting it", () => {
  expect(formatDay("2026-12-30")).toBe("Wednesday 30 December 2026");
});

it.each([
  ["00:00", "12:00 AM"],
  ["00:30", "12:30 AM"],
  ["09:05", "9:05 AM"],
  ["12:00", "12:00 PM"],
  ["13:45", "1:45 PM"],
  ["23:59", "11:59 PM"],
])("says %s as %s and reads it back", (value, said) => {
  expect(sayClock(value)).toBe(said);
  expect(joinClock(splitClock(value))).toBe(value);
});

it("shows every time with 12 hours in the event's timezone", () => {
  expect(formatClock("2026-12-30T08:05:00Z", "Asia/Dhaka")).toBe("2:05 PM");
  expect(formatDateTime("2026-12-30T18:30:00Z", "Asia/Dhaka")).toBe(
    "31 Dec, 12:30 AM",
  );
});
