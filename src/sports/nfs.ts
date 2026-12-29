import { z } from "zod";
import { compareKeys } from "./compare";
import type {
  DuelEngine,
  FieldEngine,
  FieldHeat,
  FieldKey,
  SportModule,
} from "./types";

const ms = z
  .number()
  .int()
  .min(0)
  .max(3 * 60 * 60 * 1000);

const rulesSchema = z.object({
  track: z.string().trim().max(60),
  laps: z.number().int().min(1).max(99),
  /** How several runs count: the fastest one, or all of them added up. */
  aggregate: z.enum(["best", "total"]),
  /** Rank by time, or by points for the position in each heat. */
  ranking: z.enum(["time", "points"]),
  /** Points for 1st, 2nd, 3rd and so on. */
  pointsTable: z.array(z.number().int().min(0).max(1000)).min(1).max(30),
});
export type NfsRules = z.infer<typeof rulesSchema>;

const runSchema = z.object({
  status: z.enum(["finished", "dnf", "dns", "dsq"]).nullable(),
  timeMs: ms.nullable(),
  penaltyMs: ms,
  bestLapMs: ms.nullable(),
  vehicle: z.string().trim().max(60),
});
export type NfsRun = z.infer<typeof runSchema>;

const scoreSchema = z.object({ a: runSchema, b: runSchema });
export type NfsScore = z.infer<typeof scoreSchema>;

const emptyRun = (): NfsRun => ({
  status: null,
  timeMs: null,
  penaltyMs: 0,
  bestLapMs: null,
  vehicle: "",
});

/** 102310 becomes "1:42.310". */
export function formatTime(value: number) {
  const minutes = Math.floor(value / 60_000);
  const seconds = Math.floor((value % 60_000) / 1000);
  const rest = String(value % 1000).padStart(3, "0");
  return minutes
    ? `${minutes}:${String(seconds).padStart(2, "0")}.${rest}`
    : `${seconds}.${rest}`;
}

/** Reads "1:42.31", "1:42" or "42.310". Returns null when it is not a time. */
export function parseTime(text: string): number | null {
  const match = /^(?:(\d{1,3}):)?(\d{1,3})(?:[.,](\d{1,3}))?$/.exec(
    text.trim(),
  );
  if (!match) return null;
  const [, minutes, seconds, fraction = ""] = match;
  if (minutes && Number(seconds) > 59) return null;
  return (
    Number(minutes ?? 0) * 60_000 +
    Number(seconds) * 1000 +
    Number(fraction.padEnd(3, "0"))
  );
}

/** Race time with penalties, or null without a valid finish. */
export const effectiveTime = (run: NfsRun) =>
  run.status === "finished" && run.timeMs ? run.timeMs + run.penaltyMs : null;

const STATUS_LABEL = {
  finished: "Finished",
  dnf: "DNF",
  dns: "DNS",
  dsq: "DSQ",
} as const;
/** Among people without a time: started first, disqualified last. */
const STATUS_ORDER = { finished: 0, dnf: 1, dns: 2, dsq: 3 } as const;
const LAST = Number.MAX_SAFE_INTEGER;

function runProblem(run: NfsRun): string | null {
  if (run.status !== "finished") return null;
  if (!run.timeMs) return "Enter a time for a finished run.";
  if (run.bestLapMs && run.bestLapMs > run.timeMs)
    return "The best lap cannot be slower than the whole race.";
  return null;
}

function runSummary(run: NfsRun) {
  const time = effectiveTime(run);
  if (time === null)
    return {
      valid: false,
      primary: run.status ? STATUS_LABEL[run.status] : "–",
    };
  const detail = [
    run.penaltyMs ? `+${formatTime(run.penaltyMs)} penalty` : null,
    run.bestLapMs ? `best lap ${formatTime(run.bestLapMs)}` : null,
  ].filter(Boolean);
  return {
    valid: true,
    primary: formatTime(time),
    detail: detail.join(", ") || undefined,
  };
}

/** Points for each driver in one heat. Equal times share the position. */
function heatPoints(heat: FieldHeat<NfsRun>, table: number[]) {
  const times = heat.entries.map(({ data }) => effectiveTime(data));
  return new Map(
    heat.entries.map(({ entryId }, index) => {
      const time = times[index];
      if (time == null) return [entryId, 0];
      const faster = times.filter((t) => t !== null && t! < time).length;
      return [entryId, table[faster] ?? 0];
    }),
  );
}

const field: FieldEngine<NfsRules, NfsRun> = {
  entrySchema: runSchema,
  empty: emptyRun,
  impossible: runProblem,
  incomplete: (run) => (run.status ? runProblem(run) : "has no result"),

  keys(heats, rules) {
    const runs = new Map<string, NfsRun[]>();
    const points = new Map<string, number>();
    for (const heat of heats) {
      const earned = heatPoints(heat, rules.pointsTable);
      for (const { entryId, data } of heat.entries) {
        runs.set(entryId, [...(runs.get(entryId) ?? []), data]);
        points.set(
          entryId,
          (points.get(entryId) ?? 0) + (earned.get(entryId) ?? 0),
        );
      }
    }
    return new Map(
      [...runs].map(([entryId, list]): [string, FieldKey] => {
        const times = list.map(effectiveTime);
        const valid = times.filter((time) => time !== null);
        const best = valid.length ? Math.min(...valid) : LAST;
        // Nothing from a disqualified run counts.
        const lap = Math.min(
          ...list.map((run) =>
            run.status === "dsq" ? LAST : (run.bestLapMs ?? LAST),
          ),
        );
        const absent = list.every((run) => run.status === "dns");
        const status = Math.max(
          ...list.map((run) => STATUS_ORDER[run.status ?? "dns"]),
        );
        const lapText = lap < LAST ? `best lap ${formatTime(lap)}` : undefined;

        if (rules.ranking === "points") {
          const total = points.get(entryId) ?? 0;
          return [
            entryId,
            {
              key: [
                valid.length ? 0 : 1,
                -total,
                valid.length ? best : status,
                lap,
              ],
              valid: valid.length > 0,
              absent,
              primary: `${total} pts`,
              detail: best < LAST ? `fastest ${formatTime(best)}` : undefined,
            },
          ];
        }
        if (rules.aggregate === "total") {
          const complete = valid.length === list.length;
          const total = valid.reduce((sum, time) => sum + time, 0);
          return [
            entryId,
            {
              key: [
                list.length - valid.length,
                valid.length ? total : status,
                lap,
              ],
              valid: complete,
              absent,
              primary: complete
                ? formatTime(total)
                : list.length === 1
                  ? runSummary(list[0]!).primary
                  : `${valid.length} of ${list.length} runs`,
              detail: lapText,
            },
          ];
        }
        const penalty = list.find((run) => effectiveTime(run) === best);
        return [
          entryId,
          {
            key: [valid.length ? 0 : 1, valid.length ? best : status, lap],
            valid: valid.length > 0,
            absent,
            primary:
              best < LAST ? formatTime(best) : runSummary(list[0]!).primary,
            detail: penalty ? runSummary(penalty).detail : undefined,
          },
        ];
      }),
    );
  },

  summary: runSummary,
};

const duel: DuelEngine<NfsRules, NfsScore> = {
  scoreSchema,
  empty: () => ({ a: emptyRun(), b: emptyRun() }),
  impossible: (score) => runProblem(score.a) ?? runProblem(score.b),

  evaluate(score) {
    if (!score.a.status || !score.b.status)
      return { ok: false, problems: ["Enter a result for both drivers."] };
    const impossible = runProblem(score.a) ?? runProblem(score.b);
    if (impossible) return { ok: false, problems: [impossible] };

    const key = (run: NfsRun) => [
      effectiveTime(run) ?? LAST,
      run.bestLapMs ?? LAST,
    ];
    if (effectiveTime(score.a) === null && effectiveTime(score.b) === null)
      return {
        ok: false,
        problems: ["Neither driver finished. Run the race again."],
      };
    const order = compareKeys(key(score.a), key(score.b));
    return order === 0
      ? {
          ok: false,
          problems: ["Equal times. Run the race again."],
        }
      : { ok: true, outcome: order < 0 ? "a" : "b" };
  },

  summary(score) {
    const a = runSummary(score.a);
    const b = runSummary(score.b);
    return { a: a.primary, b: b.primary };
  },

  tally: () => ({
    a: { scored: 0, minor: 0 },
    b: { scored: 0, minor: 0 },
  }),
};

export const nfs: SportModule<NfsRules, NfsScore, NfsRun> = {
  sport: "nfs",
  name: "Need for Speed",
  entryNoun: "driver",
  scoredNoun: "",
  minorNoun: "",
  formats: ["rounds", "knockout"],
  groupRounds: { groups: [6, 4, 2], size: 4, through: 2 },
  startsInGroups: true,
  tiebreakers: ["headToHead", "wins"],
  points: { win: 1, draw: 0, loss: 0 },
  rulesSchema,
  defaultRules: {
    track: "",
    laps: 3,
    aggregate: "best",
    ranking: "time",
    pointsTable: [10, 8, 6, 5, 4, 3, 2, 1],
  },
  describeRules: (rules, format) => {
    const race = `${rules.laps} ${rules.laps === 1 ? "lap" : "laps"}${rules.track ? ` of ${rules.track}` : ""}`;
    if (format === "knockout") return `Head to head over ${race}`;
    if (rules.ranking === "points") return `${race}, points for each heat`;
    return `${race}, ${rules.aggregate === "best" ? "fastest run counts" : "all runs added up"}`;
  },
  duel,
  field,
};
