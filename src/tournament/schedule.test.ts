import { describe, expect, it } from "vitest";
import { planMatches, type Booked, type ToPlan } from "./schedule";

const minute = 60_000;
const match = (block: string, ...people: string[]): ToPlan => ({
  block,
  people,
});
const plan = (matches: ToPlan[], venues = ["T1"], busy: Booked[] = []) =>
  planMatches(matches, { start: 0, minutes: 10, venues, busy }).map(
    ({ start, venue }) => `${start / minute} ${venue}`,
  );

describe("planMatches", () => {
  it("fills every table and starts a round after the one before", () => {
    const rounds = [
      match("1", "a", "b"),
      match("1", "c", "d"),
      match("1", "e", "f"),
      match("2", "a", "c"),
    ];
    expect(plan(rounds, ["T1", "T2"])).toEqual([
      "0 T1",
      "0 T2",
      "10 T1",
      "20 T1",
    ]);
  });

  it("waits for a player and a table busy in another competition", () => {
    const busy = [
      { start: 0, end: 25 * minute, venue: "Console", people: ["a"] },
      { start: 10 * minute, end: 20 * minute, venue: "t1", people: ["x"] },
    ];
    expect(
      plan([match("1", "a", "b"), match("1", "c", "d")], ["T1"], busy),
    ).toEqual(["25 T1", "0 T1"]);
  });

  it("does not squeeze a match into a gap that is too short", () => {
    const busy = [
      { start: 5 * minute, end: 9 * minute, venue: "T1", people: [] },
    ];
    expect(plan([match("1", "a", "b")], ["T1"], busy)).toEqual(["9 T1"]);
  });

  it("plans one match at a time when no table is named", () => {
    const busy = [{ start: 0, end: 30 * minute, venue: "T9", people: ["x"] }];
    expect(
      plan([match("1", "a", "b"), match("1", "c", "d")], [""], busy),
    ).toEqual(["0 ", "10 "]);
  });
});
