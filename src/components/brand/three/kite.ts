import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type Mesh,
} from "three";
import {
  cloth,
  moveCloth,
  moveRope,
  rope,
  spring,
  type RopePoint,
  type Spring,
} from "@/lib/physics";
import { paint, picture, solid } from "./parts";
import type { Build } from "./stage";

type Spot = readonly [x: number, y: number];

// The company mark in metres, its cross where the spars meet. 1.6 m wide.
const UPPER: Spot[] = [
  [0, 0.815],
  [-0.792, 0],
  [-0.31, -0.633],
  [0, -0.314],
  [0.31, -0.633],
  [0.792, 0],
];
const LOWER: Spot[] = [
  [0, -0.51],
  [-0.225, -0.744],
  [0, -1.04],
  [0.225, -0.744],
];
/** Where the panels of each sail meet, and how far that is in front. */
const CROSS = { at: [0, 0.09] as Spot, depth: 0.2 };
const KNOT = { at: [0, -0.75] as Spot, depth: 0.07 };
const GREENS = [
  "#a8dc0e",
  "#7fb008",
  "#4c7603",
  "#3a5d02",
  "#659407",
  "#93c60b",
];
const SILK = ["#cbff00", "#8fc400", "#f4ffd0", "#a8dc0e", "#6f9c05"];
const WHITES = ["#ffffff", "#dfe8d6", "#c4d0ba", "#eef3e8"];

/** The colours of the five sports, as bands along the tail. */
const BANDS = [
  ["#2f5bff", "#3cac3b", "#e61d25"],
  ["#f0d9b5", "#7a5434", "#f0d9b5"],
  ["#ff2d8a", "#8a35ff", "#1fd6ff"],
  ["#d9252d", "#efe0c0", "#0f9a50"],
  ["#e0261c", "#ffffff", "#e0261c"],
].flat();

// The picture covers this square of the kite.
const [LEFT, TOP, SIZE] = [-1, 0.9, 2];

/** Printed and sewn cloth: panels, seams, hems and stronger corners. */
const sailPicture = () =>
  picture(2048, (c) => {
    const scale = 2048 / SIZE;
    c.scale(scale, -scale);
    c.translate(-LEFT, -TOP);
    c.lineJoin = c.lineCap = "round";
    const line = (points: readonly Spot[], close = false) => {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      if (close) c.closePath();
    };
    const sew = (points: readonly Spot[], close = false) => {
      line(points, close);
      c.setLineDash([]);
      c.lineWidth = 0.034;
      c.strokeStyle = "#1a2a0024";
      c.stroke();
      // Two rows of thread.
      c.lineWidth = 0.02;
      c.strokeStyle = "#0c16003a";
      c.stroke();
      c.lineWidth = 0.0035;
      c.setLineDash([0.011, 0.008]);
      c.strokeStyle = "#ffffff9c";
      c.stroke();
    };
    for (const [outline, { at }, tints] of [
      [UPPER, CROSS, GREENS],
      [LOWER, KNOT, WHITES],
    ] as const) {
      outline.forEach((a, i) => {
        const b = outline[(i + 1) % outline.length]!;
        const shade = c.createLinearGradient(
          ...at,
          (a[0] + b[0]) / 2,
          (a[1] + b[1]) / 2,
        );
        shade.addColorStop(0, tints[i]!);
        shade.addColorStop(
          1,
          new Color(tints[i]!).lerp(new Color("#0a1400"), 0.1).getStyle(),
        );
        line([a, b, at], true);
        c.fillStyle = shade;
        c.fill();
        // Closes the hairline between two panels.
        c.setLineDash([]);
        c.lineWidth = 0.004;
        c.strokeStyle = tints[i]!;
        c.stroke();
      });
    }
    // Ripstop: a grid of thicker threads that stops a tear.
    c.setLineDash([]);
    c.lineWidth = 0.0016;
    for (let i = 0; i <= SIZE / 0.021; i++) {
      c.strokeStyle = i % 2 ? "#ffffff17" : "#0000001c";
      line([
        [LEFT + i * 0.021, TOP],
        [LEFT + i * 0.021, TOP - SIZE],
      ]);
      c.stroke();
      line([
        [LEFT, TOP - i * 0.021],
        [LEFT + SIZE, TOP - i * 0.021],
      ]);
      c.stroke();
    }
    for (const [outline, { at }] of [
      [UPPER, CROSS],
      [LOWER, KNOT],
    ] as const) {
      for (const corner of outline) sew([corner, at]);
      sew(outline, true);
      // Dark patches where the rods push.
      c.save();
      line(outline, true);
      c.clip();
      for (const [x, y] of outline) {
        if (y === UPPER[3]![1]) continue;
        c.beginPath();
        c.arc(x, y, 0.075, 0, 7);
        c.fillStyle = "#10180ae0";
        c.fill();
        c.setLineDash([0.011, 0.008]);
        c.lineWidth = 0.0035;
        c.strokeStyle = "#ffffff90";
        c.beginPath();
        c.arc(x, y, 0.066, 0, 7);
        c.stroke();
      }
      c.restore();
    }
  });

/**
 * One sail. Every panel is sewn to the rods at its seams and along the front
 * edges. Between them the cloth is free, and the wind fills it.
 */
function sail(
  outline: Spot[],
  middle: { at: Spot; depth: number },
  /** Sides of the outline with a rod in them. */
  stiff: number[],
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
        a[0] * u + b[0] * v + middle.at[0] * w,
        a[1] * u + b[1] * v + middle.at[1] * w,
        middle.depth * w,
      ];
      const key = spot.map((value) => Math.round(value * 1e4)).join();
      let index = known.get(key);
      if (index === undefined) {
        index = points.length / 3;
        known.set(key, index);
        points.push(...spot);
      }
      if (!i || !j || (i + j === cuts && stiff.includes(side))) sewn.add(index);
      return index;
    };
    for (let i = 0; i < cuts; i++)
      for (let j = 0; j < cuts - i; j++) {
        faces.push(at(i, j), at(i + 1, j), at(i, j + 1));
        if (i + j < cuts - 1)
          faces.push(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
      }
  });
  const body = cloth(points, faces, sewn, 0.012);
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

/** The rods, their joints and the lines that hold the kite at its angle. */
function frame() {
  const group = new Group();
  const carbon = paint("#15181b", 0.3, { clearcoat: 1, metalness: 0.3 });
  const joint = paint("#cbff00", 0.4, { clearcoat: 0.6 });
  const string = paint("#e8f0dd", 0.6);
  const v = ([x, y]: Spot, z: number) => new Vector3(x, y, z);
  const rod = (from: Vector3, to: Vector3, radius: number, bend = 0) => {
    const middle = from.clone().lerp(to, 0.5);
    middle.z -= bend;
    const curve = new CatmullRomCurve3([from, middle, to]);
    group.add(
      solid(new TubeGeometry(curve, bend ? 24 : 2, radius, 10), carbon),
    );
  };
  const behind = -0.012;
  const cross = v(CROSS.at, CROSS.depth + behind);
  const knot = v(KNOT.at, KNOT.depth + behind);
  for (const corner of UPPER) rod(v(corner, behind), cross, 0.0075);
  for (const corner of LOWER) rod(v(corner, behind), knot, 0.006);
  rod(v(UPPER[0]!, behind), v(UPPER[1]!, behind), 0.006);
  rod(v(UPPER[0]!, behind), v(UPPER[5]!, behind), 0.006);
  // The spar bows back and keeps the sail tight, the spine joins both parts.
  rod(v(UPPER[1]!, behind), v(UPPER[5]!, behind), 0.008, 0.1);
  rod(v(UPPER[3]!, behind), v(LOWER[0]!, behind), 0.0075);
  for (const corner of [...UPPER, ...LOWER]) {
    const cap = solid(new SphereGeometry(0.017, 20, 14), joint);
    cap.position.copy(v(corner, behind));
    group.add(cap);
  }
  const hub = solid(new CylinderGeometry(0.026, 0.026, 0.03, 24), joint);
  hub.rotation.x = Math.PI / 2;
  hub.position.copy(v(CROSS.at, CROSS.depth + 0.004));
  group.add(hub);
  const tow = new Vector3(0, -0.02, 0.62);
  for (const [end, z] of [
    [CROSS.at, CROSS.depth],
    [UPPER[1]!, 0],
    [UPPER[5]!, 0],
    [KNOT.at, KNOT.depth],
  ] as const) {
    const curve = new CatmullRomCurve3([
      v(end, z),
      v(end, z)
        .lerp(tow, 0.5)
        .add(new Vector3(0, -0.012, 0)),
      tow,
    ]);
    group.add(solid(new TubeGeometry(curve, 10, 0.0022, 5), string));
  }
  const ring = solid(new SphereGeometry(0.011, 16, 12), joint);
  ring.position.copy(tow);
  group.add(ring);
  return { group, tow };
}

/** A silk ribbon that follows a rope and twists on its way. */
function ribbon(
  from: Vector3,
  count: number,
  gap: number,
  width: number,
  colours: string[],
  phase: number,
) {
  const map = picture(512, (c) => {
    colours.forEach((colour, i) => {
      const high = 512 / colours.length;
      c.fillStyle = colour;
      c.fillRect(0, i * high, 512, high + 1);
    });
    // A hem on both sides.
    c.fillStyle = "#00000026";
    c.fillRect(0, 0, 46, 512);
    c.fillRect(466, 0, 46, 512);
  });
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(count * 6), 3);
  geometry.setAttribute("position", position);
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < count; i++) {
    uv.push(0, 1 - i / (count - 1), 1, 1 - i / (count - 1));
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const mesh = solid(
    geometry,
    paint("#ffffff", 0.42, {
      map,
      side: DoubleSide,
      sheen: 1,
      sheenRoughness: 0.3,
      emissive: "#ffffff",
      emissiveMap: map,
      emissiveIntensity: 0.16,
    }),
  );
  mesh.frustumCulled = false;
  const start = new Vector3();
  const [way, side, last] = [new Vector3(), new Vector3(), new Vector3()];
  let points: RopePoint[] | undefined;
  return {
    mesh,
    step(kite: Group, wind: number, time: number, dt: number) {
      start.copy(from).applyMatrix4(kite.matrixWorld);
      points ??= rope(start, count, gap);
      moveRope(
        points,
        start,
        gap,
        // Behind the kite the air rolls, and the rolls run down the ribbon.
        (i) => {
          const far = i / count;
          const roll = time * 5.4 - i * gap * 9 + phase;
          const swirl = Math.sin(roll) * (0.9 + far * 4);
          return {
            x: -wind * 0.52 + Math.cos(roll * 0.7) * far,
            y: swirl + 0.5,
            z: -wind * 0.2 + swirl * 0.7,
          };
        },
        2.6,
        dt,
      );
    },
    draw(time: number) {
      if (!points) return;
      last.set(1, 0, 0);
      points.forEach((point, i) => {
        const [a, b] = [
          points![Math.max(0, i - 1)]!,
          points![Math.min(count - 1, i + 1)]!,
        ];
        way.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
        // Carries the direction across along the rope, then adds the twist.
        side.copy(last).addScaledVector(way, -last.dot(way)).normalize();
        last.copy(side);
        side.applyAxisAngle(
          way,
          Math.sin(time * 1.7 - i * 0.24 + phase) * 1.1 * Math.min(1, i / 6),
        );
        const half = (width / 2) * (1 - 0.35 * (i / count));
        const { x, y, z } = side.multiplyScalar(half);
        position.setXYZ(i * 2, point.x - x, point.y - y, point.z - z);
        position.setXYZ(i * 2 + 1, point.x + x, point.y + y, point.z + z);
      });
      position.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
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

/** The kite without its tails, for pictures as well. */
export function kite() {
  const map = sailPicture();
  const fabric = paint("#ffffff", 0.5, {
    map,
    side: DoubleSide,
    sheen: 0.35,
    sheenColor: "#e4ff8a",
    sheenRoughness: 0.35,
    clearcoat: 0.35,
    clearcoatRoughness: 0.4,
    // Thin cloth with the sun behind it.
    emissive: "#ffffff",
    emissiveMap: map,
    emissiveIntensity: 0.1,
  });
  const sails = [sail(UPPER, CROSS, [0, 5], 11), sail(LOWER, KNOT, [0, 3], 6)];
  const { group: rods, tow } = frame();
  const group = new Group();
  group.add(
    ...sails.map(({ geometry }): Mesh => solid(geometry, fabric)),
    rods,
  );
  return { group, sails, tow };
}

/** The company's kite on its line, steered through the gusts. */
export const kiteShow: Build = (scene) => {
  const { group, sails, tow } = kite();
  const tails = [
    ribbon(new Vector3(0, -1.04, 0), 46, 0.041, 0.095, BANDS, 0),
    ribbon(new Vector3(-0.31, -0.633, 0), 30, 0.036, 0.062, SILK, 1.4),
    ribbon(new Vector3(0.31, -0.633, 0), 30, 0.036, 0.062, SILK, 2.9),
  ];
  const air = streaks(16);
  const line = new Line(
    new BufferGeometry().setAttribute(
      "position",
      new BufferAttribute(new Float32Array(32 * 3), 3),
    ),
    new LineBasicMaterial({
      color: "#dfe9cf",
      transparent: true,
      opacity: 0.7,
    }),
  );
  line.frustumCulled = false;
  scene.add(group, line, air.mesh, ...tails.map(({ mesh }) => mesh));

  const still = (value = 0): Spring => ({ value, speed: 0 });
  const [x, y, yaw, tilt, roll] = [
    still(),
    still(),
    still(0.3),
    still(),
    still(-0.1),
  ];
  const aim = { x: 0, y: 0 };
  let time = 0;
  let gust = 0;
  let wind = 5;
  /** Turns it still has to fly after a click. */
  let loops = 0;
  let turned = 0;
  let odd = false;

  const step = (dt: number) => {
    time += dt;
    gust *= 1 - 0.8 * dt;
    // Wind is never even: slow swells with quicker gusts on top.
    wind =
      4.8 +
      1.2 * Math.sin(time * 0.53) +
      0.8 * Math.sin(time * 1.31 + 1) +
      0.5 * Math.sin(time * 2.9 + 2) +
      gust;
    // A slow figure of eight, pulled towards the pointer.
    const [goX, goY] = [
      0.17 * Math.sin(time * 0.62) + aim.x * 0.32,
      0.075 * Math.sin(time * 1.24) - aim.y * 0.2,
    ];
    if (loops > turned) turned = Math.min(loops, turned + dt * 0.75);
    const round = turned * 2 * Math.PI;
    spring(x, goX + Math.sin(round) * 0.14, 0.7, 0.55, dt);
    spring(
      y,
      goY + (wind - 4.8) * 0.03 + (1 - Math.cos(round)) * 0.05,
      0.75,
      0.5,
      dt,
    );
    // It turns into its own sideways movement and leans back in a gust.
    spring(yaw, 0.16 + x.speed * 0.9 + aim.x * 0.25, 0.7, 0.4, dt);
    spring(tilt, 0.14 - (wind - 4.8) * 0.055 - y.speed * 0.4, 0.8, 0.4, dt);
    spring(roll, -0.16 - x.speed * 1.5, 0.8, 0.4, dt);
    group.position.set(0.22 + x.value, 0.42 + y.value, 0);
    group.rotation.set(tilt.value, yaw.value, roll.value - round);
    group.updateMatrixWorld();
    for (const tail of tails) tail.step(group, wind, time, dt);
    air.step(wind, dt);
    // The cloth needs only every second step.
    if ((odd = !odd)) for (const part of sails) part.step(wind, time, dt * 2);
  };
  // The tails start in the wind, not hanging straight down.
  for (let i = 0; i < 960; i++) step(1 / 240);

  const from = new Vector3();
  return {
    camera: {
      from: [-0.5, -0.55, 6],
      at: [0, -0.33, 0],
      width: 2.6,
      height: 3.6,
    },
    rim: "#f4ffc9",
    step,
    draw() {
      for (const part of sails) part.draw();
      for (const tail of tails) tail.draw(time);
      air.draw(wind);
      // The line to the hand of the flyer sags under its own weight.
      group.localToWorld(from.copy(tow));
      const position = line.geometry.getAttribute(
        "position",
      ) as BufferAttribute;
      for (let i = 0; i < 32; i++) {
        const t = i / 31;
        position.setXYZ(
          i,
          from.x + t * 0.9,
          from.y - t * 2.7 - Math.sin(t * Math.PI) * 0.16,
          from.z + t * 1.5,
        );
      }
      position.needsUpdate = true;
    },
    aim(px, py) {
      aim.x = px;
      aim.y = py;
    },
    poke() {
      gust = 2.5;
      if (loops === turned) loops++;
    },
  };
};
