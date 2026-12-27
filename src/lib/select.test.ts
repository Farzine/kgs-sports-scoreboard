import { describe, expect, it } from "vitest";
import type { MatchView } from "@/server/views";
import { inOrder, type Sport } from "@/sports";
import { liveMatches } from "./select";

describe("Order of the sports", () => {
  it("does not depend on how an event stored them", () => {
    expect(inOrder(["darts", "nfs", "chess", "fifa", "table-tennis"])).toEqual([
      "table-tennis",
      "fifa",
      "chess",
      "nfs",
      "darts",
    ]);
    expect(inOrder(["chess", "table-tennis"])).toEqual([
      "table-tennis",
      "chess",
    ]);
  });

  it("comes before the starting time of live matches", () => {
    const match = (id: string, sport: Sport, startedAt: string) =>
      ({ id, sport, startedAt, status: "live" }) as MatchView;
    const live = liveMatches([
      match("darts", "darts", "2026-12-27T08:00:00Z"),
      match("late", "table-tennis", "2026-12-27T10:00:00Z"),
      match("early", "table-tennis", "2026-12-27T09:00:00Z"),
      match("fifa", "fifa", "2026-12-27T08:30:00Z"),
    ]);
    expect(live.map((item) => item.id)).toEqual([
      "early",
      "late",
      "fifa",
      "darts",
    ]);
  });
});
