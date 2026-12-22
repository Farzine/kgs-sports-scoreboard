import { describe, expect, it } from "vitest";
import {
  flight,
  moveBall,
  moveRope,
  rope,
  spring,
  throwTo,
  type Ball,
} from "./physics";

const DT = 1 / 240;
const kind = { radius: 0.11, restitution: 0.7, friction: 0.5 };
const drop = (more: Partial<Ball> = {}): Ball => ({
  x: 0,
  y: 1.11,
  vx: 0,
  vy: 0,
  spin: 0,
  ...more,
});

describe("moveBall", () => {
  it("bounces back to restitution² of the height", () => {
    const ball = drop();
    let top = 0;
    let bounced = false;
    for (let i = 0; i < 240; i++) {
      moveBall(ball, kind, DT);
      if (ball.vy > 0) bounced = true;
      if (bounced) top = Math.max(top, ball.y - kind.radius);
    }
    expect(top).toBeGreaterThan(0.45);
    expect(top).toBeLessThan(0.53);
  });

  it("comes to rest on the ground, never below it", () => {
    const ball = drop();
    for (let i = 0; i < 240 * 8; i++) {
      moveBall(ball, kind, DT);
      expect(ball.y).toBeGreaterThanOrEqual(kind.radius);
    }
    expect(ball.y).toBe(kind.radius);
  });

  it("rolls without sliding once the ground has gripped it", () => {
    const ball = drop({ vx: 1.2 });
    for (let i = 0; i < 240 * 8; i++) moveBall(ball, kind, DT);
    expect(ball.vx).toBeGreaterThan(0);
    expect(ball.spin * kind.radius).toBeCloseTo(ball.vx, 5);
  });
});

describe("throwTo", () => {
  it("lands on the target, along a curve", () => {
    const from = { x: 0, y: 1.7, z: 2.37 };
    const to = { x: 0.1, y: 1.83, z: 0 };
    const speed = throwTo(from, to, 0.18);
    const end = flight(from, speed, 0.18);
    expect(end.x).toBeCloseTo(to.x);
    expect(end.y).toBeCloseTo(to.y);
    expect(end.z).toBeCloseTo(to.z);
    expect(flight(from, speed, 0.09).y).toBeGreaterThan((from.y + to.y) / 2);
  });
});

describe("spring", () => {
  it("swings past the target and settles on it", () => {
    const state = { value: 0, speed: 0 };
    let most = 0;
    for (let i = 0; i < 240 * 4; i++) {
      spring(state, 1, 2, 0.2, DT);
      most = Math.max(most, state.value);
    }
    expect(most).toBeGreaterThan(1.2);
    expect(state.value).toBeCloseTo(1, 2);
  });
});

describe("moveRope", () => {
  const calm = { x: 0, y: 0, z: 0 };
  const run = (wind: typeof calm) => {
    const points = rope(calm, 12, 0.1);
    for (let i = 0; i < 240 * 6; i++)
      moveRope(points, calm, 0.1, () => wind, 2, 1 / 120);
    return points;
  };

  it("hangs straight down without wind and keeps its length", () => {
    const end = run(calm).at(-1)!;
    expect(end.x).toBeCloseTo(0, 3);
    expect(end.y).toBeCloseTo(-1.1, 1);
  });

  it("is blown to the side by wind", () => {
    const points = run({ x: -6, y: 0, z: 0 });
    expect(points.at(-1)!.x).toBeLessThan(-0.4);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeCloseTo(0.1, 1);
    }
  });
});
