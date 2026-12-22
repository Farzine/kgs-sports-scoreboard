import { chess } from "./chess";
import { darts } from "./darts";
import { fifa } from "./fifa";
import { nfs } from "./nfs";
import { tableTennis } from "./table-tennis";
import type { Format, Sport, SportModule } from "./types";

export const sports: Record<Sport, SportModule> = {
  fifa,
  chess,
  nfs,
  darts,
  "table-tennis": tableTennis,
};

export const FORMAT_LABELS: Record<Format, string> = {
  groups_knockout: "Groups and knockout",
  knockout: "Knockout",
  round_robin: "Round robin",
  swiss: "Swiss",
  rounds: "Ranked rounds",
};

export const isField = (format: Format) => format === "rounds";

export function duelEngine(sport: Sport) {
  const engine = sports[sport].duel;
  if (!engine) throw new Error(`${sport} has no head-to-head scoring`);
  return engine;
}

export function fieldEngine(sport: Sport) {
  const engine = sports[sport].field;
  if (!engine) throw new Error(`${sport} has no ranked-round scoring`);
  return engine;
}

export * from "./types";
