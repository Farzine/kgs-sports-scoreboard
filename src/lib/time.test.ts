import { expect, it } from "vitest";
import { formatDay, fromLocalInput, isTimeZone, toLocalInput } from "./time";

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
