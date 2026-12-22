import type { Sport } from "@/sports";
import { fifaTotal, type FifaScore } from "@/sports/fifa";
import { formatTime, type NfsRun, type NfsScore } from "@/sports/nfs";
import {
  playX01,
  type DartsEntry,
  type DartsRules,
  type DartsScore,
} from "@/sports/darts";
import type { CompetitionView } from "@/server/views";

export interface Highlight {
  sport: Sport;
  label: string;
  value: string;
  name: string;
  competition: string;
}

/** The best single performance of the day in each sport, once there is one. */
export function highlights(competitions: CompetitionView[]): Highlight[] {
  const best = new Map<Sport, Highlight & { rank: number }>();
  const offer = (
    { sport, name: competition }: CompetitionView,
    label: string,
    name: string,
    rank: number,
    value: string,
  ) => {
    if (rank > (best.get(sport)?.rank ?? 0))
      best.set(sport, { sport, label, value, name, competition, rank });
  };

  for (const competition of competitions) {
    const totals = new Map<string, number>();
    const add = (name: string, amount: number) =>
      totals.set(name, (totals.get(name) ?? 0) + amount);

    for (const match of competition.matches) {
      const [a, b] = match.sides;
      const played = match.status === "completed";
      if (competition.sport === "nfs") {
        const runs =
          a && b
            ? match.score
              ? [
                  { name: a.name, run: (match.score as NfsScore).a },
                  { name: b.name, run: (match.score as NfsScore).b },
                ]
              : []
            : match.field.map((slot) => ({
                name: slot.name,
                run: slot.data as NfsRun,
              }));
        for (const { name, run } of runs)
          if (run.bestLapMs && run.status !== "dsq")
            offer(
              competition,
              "Fastest lap",
              name,
              1 / run.bestLapMs,
              formatTime(run.bestLapMs),
            );
      } else if (competition.sport === "darts") {
        const turns = [
          ...match.field.map((slot) => ({
            name: slot.name,
            list: (slot.data as DartsEntry).turns,
          })),
          ...((match.score as DartsScore | null)?.legs ?? []).flatMap((leg) => [
            { name: a!.name, list: leg.a },
            { name: b!.name, list: leg.b },
          ]),
        ];
        const rules = competition.rules as DartsRules;
        const countdown = rules.scoring === "x01" || match.sides.length > 0;
        for (const { name, list } of turns) {
          const busts = countdown ? playX01(list, rules).busts : [];
          for (const [index, turn] of list.entries())
            if (!busts.includes(index))
              offer(competition, "Highest turn", name, turn, String(turn));
        }
      } else if (played && match.score && a && b) {
        if (competition.sport === "fifa") {
          const goals = fifaTotal(match.score as FifaScore);
          add(a.name, goals.a);
          add(b.name, goals.b);
        } else if (match.winner) add(match.winner === "a" ? a.name : b.name, 1);
      }
    }
    for (const [name, total] of totals)
      offer(
        competition,
        competition.sport === "fifa" ? "Most goals" : "Most wins",
        name,
        total,
        String(total),
      );
  }
  return [...best.values()].map(({ rank: _, ...item }) => item);
}
