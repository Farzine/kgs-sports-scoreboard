import { describe, expect, it } from "vitest";
import { lob, PITCH, rollOn } from "./football";

describe("the football", () => {
  it("bounces and rolls for ten minutes without leaving the pitch", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const ball = { x: 0, y: 0.38, vx: 0, vy: 0, spin: 0 };
    let [farthest, highest, still] = [0, 0, 0];
    for (let i = 0; i < 240 * 600; i++) {
      if (rollOn(ball, 1 / 240) && (still += 1 / 240) > 1.6) {
        still = 0;
        lob(ball, random);
      }
      farthest = Math.max(farthest, Math.abs(ball.x));
      highest = Math.max(highest, ball.y);
    }
    // It moves about, and all of the ball stays above the grass.
    expect(farthest).toBeGreaterThan(0.1);
    expect(farthest).toBeLessThan(PITCH - 0.11);
    expect(highest).toBeLessThan(0.4);
  });
});
