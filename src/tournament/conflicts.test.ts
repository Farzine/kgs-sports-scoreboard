import { expect, it } from "vitest";
import { findConflicts, type Booking } from "./conflicts";

const ann = { id: "ann", name: "Ann" };
const bob = { id: "bob", name: "Bob" };
const booking = (
  id: string,
  time: string,
  venue: string,
  people = [ann],
): Booking => ({
  id,
  label: id,
  start: new Date(`2026-12-30T${time}:00Z`),
  minutes: 15,
  venue,
  people,
});

it("finds a person booked twice", () => {
  const [conflict] = findConflicts([
    booking("x", "10:00", "Table 1"),
    booking("y", "10:10", "Console 1"),
  ]);
  expect(conflict!.message).toMatch(/Ann plays in both/);
});

it("finds a table booked twice", () => {
  expect(
    findConflicts([
      booking("x", "10:00", "Table 1", [ann]),
      booking("y", "10:00", "table 1", [bob]),
    ]),
  ).toHaveLength(1);
});

it("allows matches back to back and empty venues", () => {
  expect(
    findConflicts([
      booking("x", "10:00", "", [ann]),
      booking("y", "10:15", "", [ann]),
      booking("z", "10:00", "", [bob]),
    ]),
  ).toEqual([]);
});
