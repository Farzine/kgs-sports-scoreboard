/**
 * The motion of the 3D objects, in metres, seconds and radians. No drawing
 * here, so every rule can be tested.
 */
export const GRAVITY = 9.81;

export interface Vec {
  x: number;
  y: number;
  z: number;
}

/** A value pulled to a target and slowed down, e.g. a car on its springs. */
export interface Spring {
  value: number;
  speed: number;
}

/** `hertz` is how fast it swings, `damping` 0 never stops and 1 never swings. */
export function spring(
  state: Spring,
  target: number,
  hertz: number,
  damping: number,
  dt: number,
) {
  const w = 2 * Math.PI * hertz;
  state.speed +=
    (w * w * (target - state.value) - 2 * damping * w * state.speed) * dt;
  state.value += state.speed * dt;
}

export interface Ball {
  x: number;
  /** Height of the middle of the ball. */
  y: number;
  vx: number;
  vy: number;
  /** Turns forward when positive, as a ball that rolls to the right does. */
  spin: number;
}

export interface BallKind {
  radius: number;
  /** Share of the speed that is left after a bounce. */
  restitution: number;
  /** Grip of the ground. */
  friction: number;
}

/**
 * One step of a hollow ball above flat ground. On contact the ground takes
 * speed from a sliding ball and turns it into spin, or the other way round.
 */
export function moveBall(ball: Ball, kind: BallKind, dt: number) {
  ball.vy -= GRAVITY * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.y > kind.radius || ball.vy >= 0) return;
  ball.y = kind.radius;
  // Too slow to leave the ground again: it lies still from here on.
  const rebound = -ball.vy * kind.restitution;
  const push = -ball.vy + (rebound < 0.25 ? 0 : rebound);
  ball.vy = rebound < 0.25 ? 0 : rebound;
  // A thin shell has the inertia 2/3 m r², so 2/5 of the slip goes to speed.
  const slip = ball.vx - ball.spin * kind.radius;
  const most = kind.friction * push;
  const change = Math.max(-most, Math.min(most, -0.4 * slip));
  ball.vx += change;
  ball.spin -= (1.5 * change) / kind.radius;
}

/** The speed something needs to fly from one point to another in `time`. */
export const throwTo = (from: Vec, to: Vec, time: number): Vec => ({
  x: (to.x - from.x) / time,
  y: (to.y - from.y) / time + (GRAVITY * time) / 2,
  z: (to.z - from.z) / time,
});

/** Where it is after `time`. */
export const flight = (from: Vec, speed: Vec, time: number): Vec => ({
  x: from.x + speed.x * time,
  y: from.y + speed.y * time - (GRAVITY * time * time) / 2,
  z: from.z + speed.z * time,
});

export interface RopePoint extends Vec {
  /** Where it was one step ago. */
  px: number;
  py: number;
  pz: number;
}

export const rope = (start: Vec, count: number, gap: number): RopePoint[] =>
  Array.from({ length: count }, (_, i) => {
    const y = start.y - i * gap;
    return { x: start.x, y, z: start.z, px: start.x, py: y, pz: start.z };
  });

/**
 * One step of a rope that hangs from `start`: gravity pulls it down, the wind
 * takes it along, and the pieces keep their length.
 */
export function moveRope(
  points: RopePoint[],
  start: Vec,
  gap: number,
  windAt: (index: number) => Vec,
  drag: number,
  dt: number,
) {
  const carried = Math.min(1, drag * dt);
  for (const [index, point] of points.entries()) {
    const wind = windAt(index);
    // The speed moves towards that of the air.
    const step = (now: number, before: number, air: number) =>
      (now - before) * (1 - carried) + air * dt * carried;
    const next = {
      x: point.x + step(point.x, point.px, wind.x),
      y: point.y + step(point.y, point.py, wind.y) - GRAVITY * dt * dt,
      z: point.z + step(point.z, point.pz, wind.z),
    };
    point.px = point.x;
    point.py = point.y;
    point.pz = point.z;
    Object.assign(point, next);
  }
  for (let round = 0; round < 12; round++) {
    Object.assign(points[0]!, start);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const [dx, dy, dz] = [b.x - a.x, b.y - a.y, b.z - a.z];
      const length = Math.hypot(dx, dy, dz) || gap;
      const off = (length - gap) / length;
      // The first point is held, so the second one does all the moving.
      const share = i === 1 ? 0 : 0.5;
      a.x += dx * off * share;
      a.y += dy * off * share;
      a.z += dz * off * share;
      b.x -= dx * off * (1 - share);
      b.y -= dy * off * (1 - share);
      b.z -= dz * off * (1 - share);
    }
  }
}

/** Cloth: points held together by threads, some of them sewn to a frame. */
export interface Cloth {
  /** x, y and z of every point, one after the other. */
  at: Float64Array;
  /** Where they were one step ago. */
  before: Float64Array;
  /** 1 for a point that is sewn to the frame. */
  sewn: Uint8Array;
  /** Three points of every little triangle. */
  faces: number[];
  /** Two points of every thread. */
  threads: number[];
  /** How long each thread can get. */
  lengths: Float64Array;
}

/** `slack` 0.02 means that the cloth is 2% larger than the frame. */
export function cloth(
  points: number[],
  faces: number[],
  sewn: Iterable<number>,
  slack: number,
): Cloth {
  const at = Float64Array.from(points);
  const held = new Uint8Array(at.length / 3);
  for (const point of sewn) held[point] = 1;
  const pairs = new Map<string, [number, number]>();
  for (let i = 0; i < faces.length; i += 3)
    for (const [from, to] of [
      [0, 1],
      [1, 2],
      [2, 0],
    ] as const) {
      const [a, b] = [faces[i + from]!, faces[i + to]!];
      pairs.set(`${Math.min(a, b)} ${Math.max(a, b)}`, [a, b]);
    }
  const threads = [...pairs.values()].flat();
  const lengths = Float64Array.from({ length: threads.length / 2 }, (_, i) => {
    const [a, b] = [threads[i * 2]! * 3, threads[i * 2 + 1]! * 3];
    return (
      Math.hypot(
        at[a]! - at[b]!,
        at[a + 1]! - at[b + 1]!,
        at[a + 2]! - at[b + 2]!,
      ) *
      (1 + slack)
    );
  });
  return { at, before: at.slice(), sewn: held, faces, threads, lengths };
}

/**
 * One step of cloth in the wind. `push` is how hard the air presses on a spot,
 * as an acceleration straight into the cloth. Threads pull and never push.
 */
export function moveCloth(
  { at, before, sewn, faces, threads, lengths }: Cloth,
  push: (x: number, y: number) => number,
  dt: number,
) {
  const force = new Float64Array(at.length);
  const area = new Float64Array(sewn.length);
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [faces[i]! * 3, faces[i + 1]! * 3, faces[i + 2]! * 3];
    const [ux, uy, uz] = [
      at[b]! - at[a]!,
      at[b + 1]! - at[a + 1]!,
      at[b + 2]! - at[a + 2]!,
    ];
    const [vx, vy, vz] = [
      at[c]! - at[a]!,
      at[c + 1]! - at[a + 1]!,
      at[c + 2]! - at[a + 2]!,
    ];
    // Twice the area long, straight up from the triangle.
    const [nx, ny, nz] = [
      uy * vz - uz * vy,
      uz * vx - ux * vz,
      ux * vy - uy * vx,
    ];
    const hard = push(at[a]!, at[a + 1]!);
    const size = Math.hypot(nx, ny, nz);
    for (const point of [a, b, c]) {
      force[point]! += nx * hard;
      force[point + 1]! += ny * hard;
      force[point + 2]! += nz * hard;
      area[point / 3]! += size;
    }
  }
  // The air also slows the cloth down.
  const kept = Math.max(0, 1 - 2.5 * dt);
  for (let i = 0; i < sewn.length; i++) {
    if (sewn[i]) continue;
    for (let axis = i * 3; axis < i * 3 + 3; axis++) {
      const now = at[axis]!;
      at[axis] =
        now +
        (now - before[axis]!) * kept +
        (force[axis]! / area[i]!) * dt * dt -
        (axis % 3 === 1 ? GRAVITY * dt * dt : 0);
      before[axis] = now;
    }
  }
  for (let round = 0; round < 6; round++)
    for (let i = 0; i < lengths.length; i++) {
      const [p, q] = [threads[i * 2]!, threads[i * 2 + 1]!];
      const [a, b] = [p * 3, q * 3];
      const [dx, dy, dz] = [
        at[b]! - at[a]!,
        at[b + 1]! - at[a + 1]!,
        at[b + 2]! - at[a + 2]!,
      ];
      const length = Math.hypot(dx, dy, dz);
      if (length <= lengths[i]!) continue;
      const free = 2 - sewn[p]! - sewn[q]!;
      if (!free) continue;
      const off = (length - lengths[i]!) / length / free;
      if (!sewn[p]) {
        at[a]! += dx * off;
        at[a + 1]! += dy * off;
        at[a + 2]! += dz * off;
      }
      if (!sewn[q]) {
        at[b]! -= dx * off;
        at[b + 1]! -= dy * off;
        at[b + 2]! -= dz * off;
      }
    }
}
