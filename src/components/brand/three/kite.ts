import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { cloth, moveCloth, spring, type Spring } from "@/lib/physics";
import { flyer, hill, thread } from "./flyer";
import { paint, picture, solid } from "./parts";
import type { Build } from "./stage";

type Spot = readonly [x: number, y: number];

// The company mark, point by point, from public/brand/kite-games-studio.svg.
const UNIT = 0.0331;
/** From a spot in that file to metres, the middle of the wings at 0. */
const mark = (x: number, y: number): Spot => [
  (x - 23.92) * UNIT,
  (24.62 - y) * UNIT,
];
const SAIL: Spot[] = [
  mark(23.92, 0),
  mark(0, 24.62),
  mark(14.56, 43.72),
  mark(23.92, 34.08),
  mark(33.28, 43.72),
  mark(47.84, 24.62),
];
const KNOT: Spot[] = [
  mark(23.92, 40.1),
  mark(17.13, 47.09),
  mark(23.92, 56),
  mark(30.71, 47.09),
];
/** Where the string of the knot is tied. */
const NOTCH = SAIL[3]!;

// The picture covers this square of the kite.
const [LEFT, TOP, SIZE] = [-1, 0.9, 2];

/** The colours of the mark, with a fine hem around the cloth. */
const sailPicture = () =>
  picture(1024, (c) => {
    const scale = 1024 / SIZE;
    c.scale(scale, -scale);
    c.translate(-LEFT, -TOP);
    c.lineJoin = "round";
    const green = c.createRadialGradient(
      ...mark(23.92, 0.44),
      0,
      ...mark(23.92, 0.44),
      40 * UNIT,
    );
    green.addColorStop(0, "#9cc400");
    green.addColorStop(1, "#1c6212");
    for (const [outline, colour, hem] of [
      [SAIL, green, "#1d4a1424"],
      [KNOT, "#ffffff", "#5c6b5030"],
    ] as const) {
      c.beginPath();
      for (const [x, y] of outline) c.lineTo(x, y);
      c.closePath();
      c.fillStyle = c.strokeStyle = colour;
      c.fill();
      // A little over the edge, so that nothing shines through there.
      c.lineWidth = 0.03;
      c.stroke();
      c.lineWidth = 0.026;
      c.strokeStyle = hem;
      c.stroke();
    }
  });

/** One sail: sewn along its whole edge, and filled by the wind in between. */
function sail(
  outline: Spot[],
  middle: Spot,
  /** How far the wind pushes the middle back. */
  depth: number,
  cuts: number,
) {
  const points: number[] = [];
  const known = new Map<string, number>();
  const faces: number[] = [];
  const sewn = new Set<number>();
  outline.forEach((a, side) => {
    const b = outline[(side + 1) % outline.length]!;
    // `i` counts towards `a`, `j` towards `b`, the rest is the middle.
    const at = (i: number, j: number) => {
      const [u, v] = [i / cuts, j / cuts];
      const w = 1 - u - v;
      const spot = [
        a[0] * u + b[0] * v + middle[0] * w,
        a[1] * u + b[1] * v + middle[1] * w,
        -depth * (1 - (1 - w) ** 2),
      ];
      const key = spot.map((value) => Math.round(value * 1e4)).join();
      let index = known.get(key);
      if (index === undefined) {
        index = points.length / 3;
        known.set(key, index);
        points.push(...spot);
      }
      if (i + j === cuts) sewn.add(index);
      return index;
    };
    for (let i = 0; i < cuts; i++)
      for (let j = 0; j < cuts - i; j++) {
        faces.push(at(i, j), at(i + 1, j), at(i, j + 1));
        if (i + j < cuts - 1)
          faces.push(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
      }
  });
  const body = cloth(points, faces, sewn, 0.006);
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(points.length, 3),
  );
  geometry.setAttribute(
    "uv",
    new Float32BufferAttribute(
      Array.from({ length: points.length / 3 }, (_, i) => [
        (points[i * 3]! - LEFT) / SIZE,
        1 - (TOP - points[i * 3 + 1]!) / SIZE,
      ]).flat(),
      2,
    ),
  );
  const position = new BufferAttribute(new Float32Array(points.length), 3);
  geometry.setAttribute("position", position);
  geometry.setIndex(faces);
  return {
    geometry,
    step(wind: number, time: number, dt: number) {
      moveCloth(
        body,
        // Rolls of air run over the cloth, faster in more wind.
        (x, y) =>
          -wind *
          wind *
          (1.5 +
            1.1 * Math.sin(x * 7 - y * 9 + time * wind * 1.9) +
            0.7 * Math.sin(x * -13 - y * 5 + time * wind * 2.7)),
        dt,
      );
    },
    draw() {
      position.array.set(body.at);
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}

/** The rods behind the cloth, and the lines that hold the kite at its angle. */
function frame() {
  const group = new Group();
  const carbon = paint("#1c2320", 0.35, { clearcoat: 0.8 });
  const string = paint("#eef6df", 0.6);
  const v = ([x, y]: Spot, z: number) => new Vector3(x, y, z);
  const rod = (from: Spot, to: Spot, radius: number, bend = 0) => {
    // Bows back quickly at both ends, to stay behind the full cloth.
    const points = [0, 0.1, 0.5, 0.93, 1].map((t, i) =>
      v(from, -0.01)
        .lerp(v(to, -0.01), t)
        .setZ(-0.01 - bend * [0, 0.7, 1, 0.8, 0][i]!),
    );
    const curve = new CatmullRomCurve3(points);
    group.add(solid(new TubeGeometry(curve, 30, radius, 8), carbon));
  };
  // Along the edges, from wing to wing and from the nose to the notch.
  SAIL.forEach((from, i) => rod(from, SAIL[(i + 1) % SAIL.length]!, 0.0045));
  rod(SAIL[1]!, SAIL[5]!, 0.007, 0.3);
  rod(SAIL[0]!, NOTCH, 0.007, 0.36);
  const tow = new Vector3(0, 0.12, 0.2);
  for (const y of [0.42, -0.12])
    group.add(
      solid(
        new TubeGeometry(
          new CatmullRomCurve3([v([0, y], -0.14), tow]),
          1,
          0.0022,
          5,
        ),
        string,
      ),
    );
  const ring = solid(new SphereGeometry(0.009, 14, 10), string);
  ring.position.copy(tow);
  group.add(ring);
  return { group, tow };
}

/** Thin streaks that show where the wind blows. */
function streaks(count: number) {
  const mesh = new InstancedMesh(
    new PlaneGeometry(1, 0.004),
    new MeshBasicMaterial({
      color: "#e6f7b4",
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
    count,
  );
  mesh.frustumCulled = false;
  const all = Array.from({ length: count }, () => ({
    x: Math.random() * 5 - 2.5,
    y: Math.random() * 3.4 - 2,
    z: -0.6 - Math.random() * 1.6,
    fast: 0.7 + Math.random() * 0.7,
  }));
  const [matrix, turn] = [new Matrix4(), new Quaternion()];
  const [at, size] = [new Vector3(), new Vector3()];
  turn.setFromAxisAngle(new Vector3(0, 0, 1), 0.09);
  return {
    mesh,
    step(wind: number, dt: number) {
      for (const item of all)
        if ((item.x -= wind * item.fast * dt * 0.8) < -2.6) {
          item.x = 2.6;
          item.y = Math.random() * 3.4 - 2;
        }
    },
    draw(wind: number) {
      all.forEach(({ x, y, z, fast }, i) => {
        // Longest in the middle of its way, so that it never pops up.
        const long = Math.max(0, 1 - (x / 2.6) ** 2) * wind * fast * 0.09;
        matrix.compose(at.set(x, y + x * 0.09, z), turn, size.set(long, 1, 1));
        mesh.setMatrixAt(i, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** The company's kite, with the knot hanging on its short string. */
export function kite() {
  const map = sailPicture();
  const fabric = paint("#ffffff", 0.62, {
    map,
    side: DoubleSide,
    // Thin cloth with the sky behind it.
    emissive: "#ffffff",
    emissiveMap: map,
    emissiveIntensity: 0.12,
  });
  const sails = [
    sail(SAIL, [0, 0.12], 0.11, 12),
    sail(KNOT, mark(23.92, 47.4), 0.03, 6),
  ] as const;
  const { group: rods, tow } = frame();
  /** Without shadows on it, so that its colours stay those of the mark. */
  const sheet = (part: (typeof sails)[number]) => {
    const mesh = solid(part.geometry, fabric);
    mesh.receiveShadow = false;
    return mesh;
  };
  const group = new Group();
  const knot = new Group();
  const hang = solid(
    new TubeGeometry(
      new CatmullRomCurve3([
        new Vector3(...NOTCH, 0),
        new Vector3(...KNOT[0]!, 0),
      ]),
      1,
      0.004,
      6,
    ),
    paint("#eef6df", 0.6),
  );
  // Turns around the place where its string is tied.
  const inner = new Group();
  inner.add(hang, sheet(sails[1]));
  inner.position.set(-NOTCH[0], -NOTCH[1], 0);
  knot.position.set(...NOTCH, 0);
  knot.add(inner);
  group.add(sheet(sails[0]), rods, knot);
  return { group, sails, knot, tow };
}

/** Where the person stands, which way they face, and the middle of the sky. */
const STAND = new Vector3(0.95, 0, 0.5);
const FACING = -2.3;
const SKY = new Vector3(-0.24, 3.2, -2.2);

/** Someone flies the company's kite: swoops, eights and now and then a loop. */
export const kiteShow: Build = (scene) => {
  const { group, sails, knot, tow } = kite();
  group.scale.setScalar(1.75);
  const person = flyer();
  person.group.position.copy(STAND);
  person.group.rotation.y = FACING;
  person.group.scale.setScalar(1.14);
  const ground = hill(1.15, 1500);
  ground.group.position.set(STAND.x - 0.05, 0, STAND.z);
  const air = streaks(14);
  const line = thread(40, 0.0045);
  const loose = thread(14, 0.0035);
  scene.add(group, person.group, ground.group, air.mesh, line.mesh, loose.mesh);
  person.group.updateMatrixWorld();

  const still = (value = 0): Spring => ({ value, speed: 0 });
  const [x, y, z] = [still(), still(), still()];
  const [yaw, tilt, roll] = [still(), still(), still()];
  const [swing, trail] = [still(), still()];
  const aim = { x: 0, y: 0 };
  const seen = new Vector3();
  let time = 0;
  let gust = 0;
  let wind = 5;
  /** Loops it has flown and those it still has to fly. */
  let loops = 0;
  let turned = 0;
  let next = 9;
  let odd = false;

  const step = (dt: number) => {
    time += dt;
    gust *= 1 - 0.8 * dt;
    // Wind is never even: slow swells with quicker gusts on top.
    wind =
      4.8 +
      1.1 * Math.sin(time * 0.53) +
      0.7 * Math.sin(time * 1.31 + 1) +
      0.4 * Math.sin(time * 2.9 + 2) +
      gust;
    if (time > next) {
      next = time + 13;
      if (loops === turned) loops++;
    }
    if (loops > turned) turned = Math.min(loops, turned + dt * 0.55);
    // Slow in, slow out, and round in between.
    const part = turned % 1;
    const round = (part - Math.sin(part * 2 * Math.PI) / 7) * 2 * Math.PI;
    // A wide lying eight, pulled a little towards the pointer.
    const beat = time * 0.82 + 1.43;
    spring(
      x,
      0.42 * Math.sin(beat) + Math.sin(round) * 0.42 + aim.x * 0.35,
      0.9,
      0.7,
      dt,
    );
    spring(
      y,
      0.24 * Math.sin(beat * 2) +
        (1 - Math.cos(round)) * 0.24 +
        (wind - 4.8) * 0.03 -
        aim.y * 0.25,
      0.9,
      0.7,
      dt,
    );
    spring(z, -(wind - 4.8) * 0.06, 0.6, 0.7, dt);
    // It turns its nose into the way it flies and leans back in a gust.
    spring(tilt, -0.12 - (wind - 4.8) * 0.05 + y.speed * 0.3, 0.9, 0.5, dt);
    const bank = part ? 0 : -x.speed * 0.6;
    const side = Math.max(-0.35, Math.min(0.35, x.speed * 0.5));
    spring(yaw, side + aim.x * 0.3, 0.9, 0.55, dt);
    const before = roll.value;
    spring(roll, bank, 0.8, 0.6, dt);
    group.position.set(SKY.x + x.value, SKY.y + y.value, SKY.z + z.value);
    group.rotation.set(tilt.value, yaw.value, roll.value - round);
    group.updateMatrixWorld();
    // The knot comes a moment later than the kite.
    const spin = (roll.value - before) / dt - (part ? 3.4 : 0);
    spring(
      swing,
      Math.max(-0.75, Math.min(0.75, -spin * 0.16 - x.speed * 0.25)),
      1.1,
      0.32,
      dt,
    );
    spring(trail, -0.1 - (wind - 4.8) * 0.08, 1.2, 0.35, dt);

    const pull =
      Math.hypot(x.speed, y.speed) * 0.45 + gust * 0.22 + (part ? 0.35 : 0);
    seen.copy(group.position);
    person.group.worldToLocal(seen);
    person.step(seen, Math.min(1, pull), wind, dt);
    air.step(wind, dt);
    // The cloth needs only every second step.
    if ((odd = !odd)) for (const part of sails) part.step(wind, time, dt * 2);
  };
  // It is in full flight from the first picture on.
  for (let i = 0; i < 960; i++) step(1 / 240);

  const [from, to] = [new Vector3(), new Vector3()];
  return {
    camera: {
      from: [0.1, 1.75, 9.5],
      at: [0, 1.98, 0],
      width: 3.9,
      height: 5.05,
    },
    rim: "#f4ffc9",
    step,
    draw() {
      for (const part of sails) part.draw();
      knot.rotation.set(trail.value, 0, swing.value);
      person.draw(wind);
      ground.draw(time, wind);
      air.draw(wind);
      // From the hand up to the kite, tighter when it pulls.
      group.localToWorld(to.copy(tow));
      person.group.localToWorld(from.copy(person.line));
      line.set(from, to, 0.1 + 0.03 * Math.sin(time * 1.3));
      person.group.localToWorld(to.copy(person.out));
      loose.set(from, to, 0.09);
    },
    aim(px, py) {
      aim.x = px;
      aim.y = py;
    },
    poke() {
      gust = 2.2;
      if (loops === turned) loops++;
      next = time + 13;
    },
  };
};
