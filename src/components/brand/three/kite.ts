import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import {
  moveRope,
  rope,
  spring,
  type RopePoint,
  type Spring,
} from "@/lib/physics";
import { paint, solid } from "./parts";
import type { Build } from "./stage";

/** One bow on the tail for each sport, in the sport's colour. */
const BOWS = ["#3fe07f", "#ecd9b0", "#ff9a2e", "#b794ff", "#4cc4ff"];

// The company mark in metres, its cross where the spars meet. 1.6 m wide.
const UPPER = [
  [0, 0.815],
  [-0.792, 0],
  [-0.31, -0.633],
  [0, -0.314],
  [0.31, -0.633],
  [0.792, 0],
] as const;
const LOWER = [
  [0, -0.51],
  [-0.225, -0.744],
  [0, -1.04],
  [0.225, -0.744],
] as const;
const TIP = new Vector3(0, -1.04, 0);

/**
 * A sail of cloth between the rim and the cross of the spars. The wind blows
 * every panel hollow, so the shape is worked out again for each picture.
 */
function sail(
  outline: readonly (readonly [number, number])[],
  middle: [number, number],
  depth: number,
  tints: string[],
) {
  const cuts = 10;
  const flat: number[] = [];
  const shares: number[] = [];
  const colours: number[] = [];
  const index: number[] = [];
  const colour = new Color();
  outline.forEach((a, side) => {
    const b = outline[(side + 1) % outline.length]!;
    colour.set(tints[side % tints.length]!);
    // `u` counts towards `a`, `v` towards `b`, the rest is the middle.
    const first = flat.length / 3;
    const at = (i: number, j: number) =>
      first + i * (cuts + 1) - (i * (i - 1)) / 2 + j;
    for (let i = 0; i <= cuts; i++)
      for (let j = 0; j <= cuts - i; j++) {
        const [u, v] = [i / cuts, j / cuts];
        const w = 1 - u - v;
        flat.push(
          a[0] * u + b[0] * v + middle[0] * w,
          a[1] * u + b[1] * v + middle[1] * w,
          depth * w,
        );
        // How far this spot is from the seams, 1 in the middle of the panel.
        shares.push(27 * u * v * w, u + v);
        colours.push(colour.r, colour.g, colour.b);
        if (i + j < cuts) index.push(at(i, j), at(i + 1, j), at(i, j + 1));
        if (i + j < cuts - 1)
          index.push(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
      }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(flat, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  const mesh = solid(
    geometry,
    paint("#ffffff", 0.42, {
      vertexColors: true,
      side: DoubleSide,
      clearcoat: 0.6,
      clearcoatRoughness: 0.3,
      // Thin cloth with the sun behind it.
      emissive: tints[1],
      emissiveIntensity: 0.1,
    }),
  );
  const blow = (wind: number, time: number) => {
    const position = geometry.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      const [x, y] = [flat[i * 3]!, flat[i * 3 + 1]!];
      const [hollow, out] = [shares[i * 2]!, shares[i * 2 + 1]!];
      // The free edge flutters, faster in more wind.
      const flutter =
        Math.sin(time * 22 + x * 9 + y * 7) * 0.0016 * wind * out ** 3;
      position.setZ(i, flat[i * 3 + 2]! - hollow * 0.009 * wind + flutter);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  return { mesh, blow };
}

/** Ribbon tied in a knot: two loops of cloth and a bead. */
function bow(color: string) {
  const cloth = paint(color, 0.5, { side: DoubleSide });
  const group = new Group();
  for (const side of [-1, 1]) {
    const points: number[] = [];
    const cuts = 6;
    const at = (i: number, j: number) => {
      const t = i / cuts;
      const wide = 0.012 + 0.05 * t;
      points.push(
        side * t * 0.115,
        (j - 0.5) * 2 * wide,
        Math.sin(t * Math.PI) * 0.022 * (j ? 1 : -1),
      );
    };
    for (let i = 0; i < cuts; i++) {
      at(i, 0);
      at(i + 1, 0);
      at(i + 1, 1);
      at(i, 0);
      at(i + 1, 1);
      at(i, 1);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    geometry.computeVertexNormals();
    group.add(solid(geometry, cloth));
  }
  group.add(solid(new SphereGeometry(0.02, 20, 14), cloth));
  return group;
}

const thread = (count: number, color: string) => {
  const line = new Line(
    new BufferGeometry().setAttribute(
      "position",
      new Float32BufferAttribute(count * 3, 3),
    ),
    new LineBasicMaterial({ color, transparent: true, opacity: 0.75 }),
  );
  line.frustumCulled = false;
  return line;
};
const pull = (line: Line, points: { x: number; y: number; z: number }[]) => {
  const position = line.geometry.getAttribute("position") as BufferAttribute;
  points.forEach(({ x, y, z }, i) => position.setXYZ(i, x, y, z));
  position.needsUpdate = true;
};

const COUNT = 26;
const GAP = 0.046;

/** The company's kite on its line, in gusts of wind. */
export const kiteShow: Build = (scene) => {
  const upper = sail(UPPER, [0, 0.09], 0.2, [
    "#a3c81a",
    "#7fa610",
    "#567c07",
    "#456604",
    "#668f0a",
    "#8fb514",
  ]);
  const lower = sail(LOWER, [0, -0.75], 0.07, [
    "#dfe6d8",
    "#c4cfba",
    "#a9b59e",
    "#ccd6c3",
  ]);
  const wood = paint("#2b3324", 0.45, { clearcoat: 0.5 });
  const kite = new Group();
  const spar = (length: number, y: number, turn: number) => {
    const rod = solid(new CylinderGeometry(0.008, 0.008, length, 12), wood);
    rod.position.set(0, y, -0.03);
    rod.rotation.z = turn;
    return rod;
  };
  kite.add(
    upper.mesh,
    lower.mesh,
    spar(1.86, -0.112, 0),
    spar(1.56, 0, Math.PI / 2),
  );
  const tail = thread(COUNT, "#c5d3b8");
  const line = thread(24, "#c5d3b8");
  const bows = BOWS.map(bow);
  scene.add(kite, tail, line, ...bows);

  const [x, y]: Spring[] = [
    { value: 0, speed: 0 },
    { value: 0, speed: 0 },
  ];
  const [yaw, tilt, roll]: Spring[] = [
    { value: 0.3, speed: 0 },
    { value: 0, speed: 0 },
    { value: -0.1, speed: 0 },
  ];
  const tip = new Vector3();
  let points: RopePoint[] | undefined;
  let time = 0;
  let gust = 0;
  let wind = 5;
  const place = () => {
    kite.position.set(0.3 + x!.value, 0.36 + y!.value, 0);
    kite.rotation.set(tilt!.value, yaw!.value, roll!.value);
    kite.updateMatrixWorld();
    tip.copy(TIP).applyMatrix4(kite.matrixWorld);
  };

  const step = (dt: number) => {
    time += dt;
    gust *= 1 - 0.8 * dt;
    // Wind is never even: slow swells with quicker gusts on top.
    wind =
      4.6 +
      1.3 * Math.sin(time * 0.53) +
      0.9 * Math.sin(time * 1.31 + 1) +
      0.5 * Math.sin(time * 2.9 + 2) +
      gust;
    const veer = Math.sin(time * 0.37) + 0.5 * Math.sin(time * 0.91 + 0.7);
    spring(x!, veer * 0.09, 0.5, 0.45, dt);
    spring(y!, (wind - 4.6) * 0.035, 0.6, 0.4, dt);
    // It turns into its own sideways movement and leans back in a gust.
    spring(yaw!, veer * 0.34 + 0.1, 0.55, 0.35, dt);
    spring(tilt!, 0.12 - (wind - 4.6) * 0.06, 0.8, 0.35, dt);
    spring(roll!, -0.16 - x!.speed * 0.9, 0.7, 0.35, dt);
    place();
    points ??= rope(tip, COUNT, GAP);
    moveRope(
      points,
      tip,
      GAP,
      // Behind the kite the air rolls, and the rolls run down the tail.
      (i) => {
        const swirl = Math.sin(time * 5.2 - i * 0.42) * (0.6 + i * 0.09);
        return {
          x: -wind * 0.55,
          y: swirl + 0.4,
          z: -wind * 0.2 + swirl * 0.8,
        };
      },
      2.4,
      dt,
    );
  };
  // The tail starts in the wind, not hanging straight down.
  for (let i = 0; i < 960; i++) step(1 / 240);

  return {
    camera: {
      from: [-0.5, -0.5, 6],
      at: [0, -0.3, 0],
      width: 2.5,
      height: 3.3,
    },
    rim: "#e9ffb0",
    step,
    draw() {
      upper.blow(wind, time);
      lower.blow(wind, time);
      if (!points) return;
      pull(tail, points);
      bows.forEach((item, i) => {
        const at = 5 + i * 5;
        const [a, b] = [points![at - 1]!, points![at]!];
        item.position.set(b.x, b.y, b.z);
        item.rotation.set(
          Math.sin(time * 3 + i) * 0.35,
          Math.sin(time * 2.1 + i * 2) * 0.5,
          Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2,
        );
      });
      // The line to the hand of the flyer sags under its own weight.
      const from = kite.localToWorld(new Vector3(0, 0.05, 0.22));
      pull(
        line,
        Array.from({ length: 24 }, (_, i) => {
          const t = i / 23;
          return {
            x: from.x + t * 1.1,
            y: from.y - t * 2.6 - Math.sin(t * Math.PI) * 0.18,
            z: from.z + t * 1.6,
          };
        }),
      );
    },
    poke: () => (gust = 4),
  };
};
