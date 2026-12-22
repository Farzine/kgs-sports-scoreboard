import { describe, expect, it } from "vitest";
import {
  cloth,
  flight,
  jointOf,
  moveBall,
  moveCloth,
  spring,
  throwTo,
  type Ball,
  type Vec,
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

describe("moveCloth", () => {
  /** A square of 5 by 5 points, 1 m wide, sewn to a frame along its edge. */
  const sail = (slack: number) => {
    const points: number[] = [];
    const faces: number[] = [];
    const edge: number[] = [];
    for (let row = 0; row < 5; row++)
      for (let column = 0; column < 5; column++) {
        const point = row * 5 + column;
        points.push(column / 4, row / 4, 0);
        if (row % 4 === 0 || column % 4 === 0) edge.push(point);
        if (row < 4 && column < 4)
          faces.push(point, point + 1, point + 6, point, point + 6, point + 5);
      }
    return { cloth: cloth(points, faces, edge, slack), edge };
  };
  const blow = (slack: number, wind: number) => {
    const { cloth: sheet, edge } = sail(slack);
    const start = sheet.at.slice();
    for (let i = 0; i < 240 * 4; i++) moveCloth(sheet, () => wind, DT);
    return { sheet, edge, start, depth: sheet.at[12 * 3 + 2]! };
  };

  it("fills on the side the wind blows to", () => {
    expect(blow(0.03, 60).depth).toBeGreaterThan(0.05);
    expect(blow(0.03, -60).depth).toBeLessThan(-0.05);
  });

  it("is deeper with more slack, and almost flat when it is tight", () => {
    expect(blow(0.06, 60).depth).toBeGreaterThan(blow(0.02, 60).depth);
    expect(Math.abs(blow(0, 60).depth)).toBeLessThan(0.05);
  });

  it("keeps what is sewn to the frame in place and does not tear", () => {
    const { sheet, edge, start } = blow(0.03, 60);
    for (const point of edge)
      for (let axis = 0; axis < 3; axis++)
        expect(sheet.at[point * 3 + axis]).toBe(start[point * 3 + axis]);
    sheet.lengths.forEach((most, i) => {
      const [a, b] = [sheet.threads[i * 2]! * 3, sheet.threads[i * 2 + 1]! * 3];
      const length = Math.hypot(
        sheet.at[b]! - sheet.at[a]!,
        sheet.at[b + 1]! - sheet.at[a + 1]!,
        sheet.at[b + 2]! - sheet.at[a + 2]!,
      );
      expect(length).toBeLessThan(most * 1.03);
    });
  });
});

describe("jointOf", () => {
  const from = { x: 0, y: 1, z: 0 };
  const bend = { x: 0, y: 0, z: 1 };
  const gap = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  it("keeps the length of both bones and reaches the target", () => {
    const to = { x: 0.2, y: 0.5, z: 0.1 };
    const { joint, end } = jointOf(from, to, 0.42, 0.4, bend);
    expect(gap(from, joint)).toBeCloseTo(0.42, 6);
    expect(gap(joint, end)).toBeCloseTo(0.4, 6);
    expect(gap(end, to)).toBeCloseTo(0, 6);
  });

  it("bends to the side it is told to", () => {
    const to = { x: 0, y: 0.4, z: 0 };
    expect(jointOf(from, to, 0.4, 0.4, bend).joint.z).toBeGreaterThan(0.1);
    expect(
      jointOf(from, to, 0.4, 0.4, { x: 0, y: 0, z: -1 }).joint.z,
    ).toBeLessThan(-0.1);
  });

  it("stretches towards something out of reach", () => {
    const { joint, end } = jointOf(from, { x: 0, y: -5, z: 0 }, 0.4, 0.4, bend);
    expect(gap(from, end)).toBeCloseTo(0.8, 2);
    expect(end.x).toBeCloseTo(0, 6);
    expect(joint.y).toBeCloseTo(0.6, 2);
  });

  it("stays a number when the target is at the start", () => {
    const { joint, end } = jointOf(from, from, 0.3, 0.3, bend);
    for (const value of [...Object.values(joint), ...Object.values(end)])
      expect(value).toBeTypeOf("number");
    expect(Object.values(joint).every(Number.isFinite)).toBe(true);
  });
});
