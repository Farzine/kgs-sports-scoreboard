import { describe, expect, it } from "vitest";
import type { CompetitionView } from "@/server/views";
import { highlights } from "./highlights";

const competition = (sport: string, matches: unknown[]) =>
  ({ sport, name: `${sport} cup`, matches, rules: {} }) as CompetitionView;
const side = (name: string) => ({ name });

describe("highlights", () => {
  it("finds the fastest lap, but not of a disqualified driver", () => {
    const lap = (name: string, status: string, bestLapMs: number | null) => ({
      name,
      data: { status, bestLapMs },
    });
    const [best] = highlights([
      competition("nfs", [
        {
          sides: [],
          field: [
            lap("Mim", "finished", 30_500),
            lap("Saif", "dsq", 28_000),
            lap("Zahid", "finished", 30_250),
            lap("Priya", "finished", null),
          ],
        },
      ]),
    ]);
    expect(best).toMatchObject({ name: "Zahid", value: "30.250" });
  });

  it("adds up goals from final matches only, without penalties", () => {
    const match = (status: string, goals: { a: number; b: number }) => ({
      status,
      sides: [side("Arif"), side("Sadia")],
      field: [],
      score: { goals, extra: { a: 1, b: 0 }, pens: { a: 9, b: 8 } },
    });
    const [best] = highlights([
      competition("fifa", [
        match("completed", { a: 2, b: 2 }),
        match("completed", { a: 0, b: 0 }),
        match("live", { a: 0, b: 9 }),
      ]),
    ]);
    expect(best).toMatchObject({ name: "Arif", value: "4" });
  });

  it("does not call a bust the highest turn", () => {
    const [best] = highlights([
      {
        ...competition("darts", [
          {
            sides: [],
            field: [{ name: "Joy", data: { turns: [100, 100, 140] } }],
          },
        ]),
        rules: { scoring: "x01", start: 301, doubleOut: false },
      } as unknown as CompetitionView,
    ]);
    expect(best).toMatchObject({ name: "Joy", value: "100" });
  });

  it("shows nothing before anyone has played", () => {
    expect(
      highlights([
        competition("fifa", []),
        competition("darts", [{ sides: [], field: [] }]),
      ]),
    ).toEqual([]);
  });
});
