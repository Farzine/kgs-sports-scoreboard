/**
 * Runs one 3D show away from the page. The first time a browser meets a model
 * it prepares it for the graphics card, which can take seconds. In here the
 * page never waits for that, nor for the physics.
 */
import type { Sport } from "@/sports";
import { mountStage, type Build, type Stage } from "./stage";

const SHOWS: Record<Sport | "kite", () => Promise<Build>> = {
  kite: () => import("./kite").then((file) => file.kiteShow),
  fifa: () => import("./football").then((file) => file.footballShow),
  chess: () => import("./knight").then((file) => file.knightShow),
  nfs: () => import("./car").then((file) => file.carShow),
  darts: () => import("./dartboard").then((file) => file.dartsShow),
  "table-tennis": () =>
    import("./table-tennis").then((file) => file.tableTennisShow),
};

/** The first message brings the canvas, all others are calls on the stage. */
export type Order =
  | { canvas: OffscreenCanvas; show: keyof typeof SHOWS }
  | {
      [Name in keyof Stage]: { call: Name; with: Parameters<Stage[Name]> };
    }[keyof Stage];

let stage: Promise<Stage> | undefined;

addEventListener("message", async ({ data }: MessageEvent<Order>) => {
  if ("canvas" in data) {
    stage = SHOWS[data.show]().then((build) =>
      mountStage(data.canvas, build, () => postMessage("ready")),
    );
    return;
  }
  const call = (await stage)?.[data.call] as
    ((...values: unknown[]) => void) | undefined;
  call?.(...data.with);
});
