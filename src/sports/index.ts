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

/** The format as people say it, e.g. "Knockout, double elimination". */
export const formatName = (
  format: Format,
  {
    elimination,
    cut,
  }: { elimination: "single" | "double"; cut: { mode: string } },
) =>
  format === "rounds" && cut.mode === "groups"
    ? "Groups and final"
    : elimination === "double" &&
        (format === "knockout" || format === "groups_knockout")
      ? `${FORMAT_LABELS[format]}, double elimination`
      : FORMAT_LABELS[format];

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
