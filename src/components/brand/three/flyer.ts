import {
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
} from "three";
import { jointOf, spring, type Spring } from "@/lib/physics";
import { loft, paint, picture, solid } from "./parts";

/** Half the width and half the depth of a sleeve at one place. */
type Size = readonly [wide: number, deep: number];

const HOODIE = "#f3f5ee";
const DENIM = "#3a63ad";
const SKIN = "#b57a52";
const HAIR = "#1c1512";
const GREEN = "#7fb51a";

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Between the given values, evenly spread from 0 to 1. */
function blend(list: readonly Size[], t: number): Size {
  const at = Math.min(t * (list.length - 1), list.length - 1.0001);
  const [i, f] = [Math.floor(at), at % 1];
  const soft = f * f * (3 - 2 * f);
  const [a, b] = [list[i]!, list[i + 1]!];
  return [a[0] + (b[0] - a[0]) * soft, a[1] + (b[1] - a[1]) * soft];
}

/**
 * Cloth or skin around a line that moves: one closed surface per limb, so that
 * no elbow or knee ever shows a gap.
 */
function sleeve(material: Material, rings: number, around: number) {
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(
    new Float32Array((rings + 1) * (around + 1) * 3),
    3,
  );
  geometry.setAttribute("position", position);
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j <= around; j++) {
      uv.push(j / around, i / rings);
      if (i === rings || j === around) continue;
      const a = i * (around + 1) + j;
      const b = a + around + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  const mesh = solid(geometry, material);
  mesh.frustumCulled = false;
  const [at, next, way, side, front] = [0, 0, 0, 0, 0].map(
    () => new Vector3(),
  ) as [Vector3, Vector3, Vector3, Vector3, Vector3];
  return {
    mesh,
    /** `across` is the direction in which it is as wide as `wide`. */
    set(
      line: (t: number, into: Vector3) => void,
      size: (t: number) => Size,
      across: Vector3,
      fold?: (t: number, angle: number) => number,
    ) {
      for (let i = 0; i <= rings; i++) {
        const t = i / rings;
        line(t, at);
        line(Math.min(1, t + 0.01), next);
        line(Math.max(0, t - 0.01), way);
        way.subVectors(next, way).normalize();
        side.copy(across).addScaledVector(way, -across.dot(way)).normalize();
        front.crossVectors(side, way);
        const [wide, deep] = size(t);
        for (let j = 0; j <= around; j++) {
          const angle = ((j % around) / around) * 2 * Math.PI;
          const loose = 1 + (fold?.(t, angle) ?? 0);
          const [x, y] = [
            Math.cos(angle) * wide * loose,
            Math.sin(angle) * deep * loose,
          ];
          position.setXYZ(
            i * (around + 1) + j,
            at.x + side.x * x + front.x * y,
            at.y + side.y * x + front.y * y,
            at.z + side.z * x + front.z * y,
          );
        }
      }
      position.needsUpdate = true;
      geometry.computeVertexNormals();
      // The seam is one line of cloth, so both of its sides face the same way.
      const normal = geometry.getAttribute("normal") as BufferAttribute;
      for (let i = 0; i <= rings; i++) {
        const [a, b] = [i * (around + 1), i * (around + 1) + around];
        at.fromBufferAttribute(normal, a);
        next.fromBufferAttribute(normal, b).add(at).normalize();
        normal.setXYZ(a, next.x, next.y, next.z);
        normal.setXYZ(b, next.x, next.y, next.z);
      }
    },
  };
}

/** A line over a joint, with a round corner. */
function over(a: Vector3, b: Vector3, c: Vector3, round = 0.3) {
  const [from, to] = [b.clone().lerp(a, round), b.clone().lerp(c, round)];
  const [first, second] = [0.5 * (1 - round), 0.5 * (1 + round)];
  return (t: number, into: Vector3) => {
    if (t < first) into.lerpVectors(a, from, t / first);
    else if (t > second) into.lerpVectors(to, c, (t - second) / (1 - second));
    else {
      const f = (t - first) / (second - first);
      into
        .copy(from)
        .multiplyScalar((1 - f) ** 2)
        .addScaledVector(b, 2 * f * (1 - f))
        .addScaledVector(to, f * f);
    }
  };
}

/** A closed hand. It holds something along x, the arm comes from behind. */
function hand(left: boolean) {
  const group = new Group();
  const skin = paint(SKIN, 0.55, { sheen: 0.3, sheenColor: "#ffb58a" });
  const palm = solid(new SphereGeometry(0.036, 20, 16), skin);
  palm.scale.set(1, 0.62, 1.1);
  palm.position.z = 0.03;
  group.add(palm);
  for (let i = 0; i < 4; i++) {
    const finger = solid(new TorusGeometry(0.019, 0.0095, 10, 18, 4.4), skin);
    finger.rotation.set(0, Math.PI / 2, 0);
    finger.rotation.z = -0.4;
    finger.position.set(
      (i - 1.5) * 0.0175,
      -0.012,
      0.058 - (i === 3 ? 0.004 : 0),
    );
    group.add(finger);
  }
  const thumb = solid(new CapsuleGeometry(0.0105, 0.03, 6, 12), skin);
  thumb.position.set(left ? -0.03 : 0.03, 0.004, 0.056);
  thumb.rotation.set(1.1, 0, left ? 0.7 : -0.7);
  group.add(thumb);
  return group;
}

function shoe() {
  const group = new Group();
  const upper = solid(
    loft(
      [
        [-0.085, 0.045, 0.034, 0.03],
        [-0.06, 0.056, 0.048, 0.038],
        [0, 0.052, 0.044, 0.041],
        [0.07, 0.036, 0.029, 0.045],
        [0.13, 0.028, 0.021, 0.041],
        [0.168, 0.022, 0.01, 0.02],
      ],
      2.4,
      36,
      28,
    ),
    paint("#fbfcf8", 0.5, { clearcoat: 0.3 }),
  );
  const sole = solid(
    loft(
      [
        [-0.095, 0.011, 0.01, 0.03],
        [-0.05, 0.011, 0.012, 0.043],
        [0.05, 0.011, 0.012, 0.047],
        [0.13, 0.011, 0.012, 0.046],
        [0.18, 0.014, 0.009, 0.022],
      ],
      4,
      30,
      24,
    ),
    paint(GREEN, 0.6),
  );
  for (const part of [upper, sole]) {
    // Shoes are made along x, people walk along z.
    part.rotation.y = -Math.PI / 2;
    group.add(part);
  }
  return group;
}

function head() {
  const group = new Group();
  // A little larger than life reads better from far away.
  group.scale.setScalar(1.1);
  const skin = paint(SKIN, 0.55, { sheen: 0.3, sheenColor: "#ffb58a" });
  const hair = paint(HAIR, 0.75, { sheen: 0.6, sheenColor: "#6b5040" });
  const cap = paint(GREEN, 0.75, { sheen: 0.4, sheenColor: "#dfff8a" });
  const add = (
    geometry: BufferGeometry,
    material: Material,
    at: [number, number, number],
    scale: [number, number, number] = [1, 1, 1],
    turn: [number, number, number] = [0, 0, 0],
  ) => {
    const mesh = solid(geometry, material);
    mesh.position.set(...at);
    mesh.scale.set(...scale);
    mesh.rotation.set(...turn);
    group.add(mesh);
    return mesh;
  };
  const ball = new SphereGeometry(1, 36, 28);
  add(ball, skin, [0, 0.02, 0], [0.078, 0.1, 0.092]);
  // Jaw, chin and nose.
  add(ball, skin, [0, -0.04, 0.022], [0.062, 0.062, 0.066]);
  add(ball, skin, [0, -0.078, 0.052], [0.027, 0.02, 0.024]);
  add(ball, skin, [0, -0.008, 0.094], [0.0125, 0.021, 0.017], [-0.25, 0, 0]);
  add(ball, paint("#8e4f3a", 0.6), [0, -0.047, 0.083], [0.022, 0.005, 0.007]);
  for (const side of [1, -1]) {
    add(
      ball,
      skin,
      [side * 0.079, -0.006, -0.004],
      [0.011, 0.028, 0.019],
      [0.15, side * 0.35, 0],
    );
    add(
      ball,
      paint("#f5f2ec", 0.3),
      [side * 0.03, 0.012, 0.078],
      [0.0135, 0.008, 0.008],
    );
    add(
      ball,
      paint("#1a100c", 0.2),
      [side * 0.031, 0.012, 0.0835],
      [0.006, 0.0065, 0.004],
    );
    add(
      ball,
      hair,
      [side * 0.031, 0.03, 0.084],
      [0.018, 0.0042, 0.006],
      [0, side * 0.3, side * -0.12],
    );
    // In front of the ear.
    add(ball, hair, [side * 0.073, 0.012, 0.022], [0.008, 0.026, 0.014]);
  }
  // Hair under the cap, cut short in the neck.
  add(ball, hair, [0, 0.016, -0.016], [0.0825, 0.088, 0.09]);
  add(ball, skin, [0, -0.012, 0.03], [0.074, 0.074, 0.068]);

  const crown = solid(
    new SphereGeometry(1, 40, 20, 0, 2 * Math.PI, 0, Math.PI / 2),
    cap,
  );
  crown.scale.set(0.09, 0.083, 0.104);
  crown.position.set(0, 0.045, -0.002);
  crown.rotation.x = -0.1;
  group.add(crown);
  add(
    new TorusGeometry(1, 0.045, 10, 48),
    cap,
    [0, 0.046, -0.002],
    [0.088, 0.102, 0.09],
    [Math.PI / 2 - 0.1, 0, 0],
  );
  add(ball, cap, [0, 0.13, -0.006], [0.009, 0.006, 0.009]);
  // The brim: a slice of a wide bowl.
  const brim = solid(
    new SphereGeometry(1, 36, 8, 0.32, Math.PI - 0.64, 1.36, 0.17),
    paint("#5f8d10", 0.7, { side: DoubleSide }),
  );
  brim.scale.set(0.094, 0.1, 0.178);
  brim.position.set(0, 0.034, 0.004);
  brim.rotation.x = 0.08;
  group.add(brim);
  return group;
}

/** The reel: line on a wooden spool, turned by its handle. */
function reel() {
  const group = new Group();
  const wood = paint("#b9783a", 0.45, { clearcoat: 0.5 });
  const bar = solid(new CylinderGeometry(0.0125, 0.0125, 0.36, 20), wood);
  const spool = solid(
    new LatheGeometry(
      [
        [0.0125, -0.075],
        [0.07, -0.075],
        [0.072, -0.066],
        [0.052, -0.062],
        [0.056, -0.03],
        [0.058, 0],
        [0.056, 0.03],
        [0.052, 0.062],
        [0.072, 0.066],
        [0.07, 0.075],
        [0.0125, 0.075],
      ].map(([x, y]) => new Vector2(x, y)),
      40,
    ),
    paint("#ffffff", 0.6, {
      map: picture(256, (c) => {
        c.fillStyle = "#c98a45";
        c.fillRect(0, 0, 256, 256);
        // The line, wound up in the middle.
        for (let i = 0; i < 44; i++) {
          c.fillStyle = i % 2 ? "#f6ffe0" : "#c9e07a";
          c.fillRect(0, 77 + i * 2.35, 256, 2.4);
        }
        c.fillStyle = "#8d5a28";
        c.fillRect(0, 0, 14, 77);
        c.fillRect(120, 0, 14, 77);
        c.fillRect(0, 180, 14, 76);
        c.fillRect(120, 180, 14, 76);
      }),
    }),
  );
  const parts = new Group();
  parts.add(bar, spool);
  parts.rotation.z = Math.PI / 2;
  group.add(parts);
  return { group, turn: parts };
}

/** The hoodie, with the company's kite on its back. */
const print = () =>
  picture(1024, (c) => {
    c.fillStyle = HOODIE;
    c.fillRect(0, 0, 1024, 1024);
    c.save();
    // The picture goes around the body. This is the middle of the back.
    c.translate(768, 372);
    c.scale(4.1, 5.6);
    c.translate(-23.92, -26);
    const cut = (points: number[][], colour: string | CanvasGradient) => {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x!, y!);
      c.closePath();
      c.fillStyle = colour;
      c.fill();
    };
    const green = c.createRadialGradient(23.9, 0.4, 0, 23.9, 0.4, 40);
    green.addColorStop(0, "#a3c811");
    green.addColorStop(1, "#3b822f");
    cut(
      [
        [23.92, 0],
        [0, 24.62],
        [14.56, 43.72],
        [23.92, 34.08],
        [33.28, 43.72],
        [47.84, 24.62],
      ],
      green,
    );
    cut(
      [
        [23.92, 40.1],
        [17.13, 47.09],
        [23.92, 56],
        [30.71, 47.09],
      ],
      "#2c3a22",
    );
    c.restore();
    // The ribbed hem.
    for (let i = 0; i < 128; i++) {
      c.fillStyle = i % 2 ? "#dfe5d3" : "#eef1e7";
      c.fillRect(i * 8, 950, 8, 74);
    }
  });

const TORSO: Size[] = [
  [0.178, 0.142],
  [0.19, 0.15],
  [0.174, 0.132],
  [0.17, 0.124],
  [0.184, 0.132],
  [0.192, 0.132],
  [0.176, 0.112],
  [0.105, 0.085],
  [0.062, 0.062],
];
const ARM: Size[] = [
  [0.07, 0.074],
  [0.068, 0.07],
  [0.06, 0.062],
  [0.058, 0.06],
  [0.054, 0.055],
  [0.05, 0.051],
  [0.037, 0.037],
];
const LEG: Size[] = [
  [0.1, 0.108],
  [0.094, 0.1],
  [0.082, 0.086],
  [0.07, 0.074],
  [0.066, 0.07],
  [0.06, 0.063],
  [0.056, 0.058],
];

const still = (value = 0): Spring => ({ value, speed: 0 });

/**
 * A person of 1.75 m who flies a kite. Made facing z, with the left hand on x.
 * The feet stand on the ground, the hands hold the line, and everything between
 * follows from that.
 */
export function flyer() {
  const group = new Group();
  const cotton = {
    sheen: 0.5,
    sheenColor: "#ffffff",
    sheenRoughness: 0.6,
  };
  const white = paint(HOODIE, 0.85, cotton);
  const denim = paint(DENIM, 0.85, {
    sheen: 0.5,
    sheenColor: "#9ebcff",
    sheenRoughness: 0.5,
  });
  const skin = paint(SKIN, 0.55, { sheen: 0.3, sheenColor: "#ffb58a" });
  const torso = sleeve(
    paint("#ffffff", 0.85, { ...cotton, map: print() }),
    44,
    40,
  );
  const neck = sleeve(skin, 6, 20);
  const arms = [sleeve(white, 34, 22), sleeve(white, 34, 22)];
  const legs = [sleeve(denim, 38, 24), sleeve(denim, 38, 24)];
  const cuffs = [0, 1].map(() =>
    solid(new TorusGeometry(0.034, 0.0085, 10, 28), white),
  );
  const hands = [hand(true), hand(false)];
  const shoes = [shoe(), shoe()];
  const face = head();
  // The hood lies folded on the back.
  const hood = new Group();
  const roll = solid(new TorusGeometry(0.076, 0.03, 16, 40), white);
  roll.scale.set(1.1, 1, 1.2);
  const pouch = solid(new SphereGeometry(1, 28, 20), white);
  pouch.scale.set(0.108, 0.048, 0.062);
  pouch.position.set(0, -0.052, 0.03);
  hood.add(roll, pouch);
  const shoulders = [0, 1].map(() =>
    solid(new SphereGeometry(0.0725, 24, 18), white),
  );
  const { group: spool, turn } = reel();
  group.add(
    torso.mesh,
    neck.mesh,
    face,
    hood,
    spool,
    ...arms.map(({ mesh }) => mesh),
    ...legs.map(({ mesh }) => mesh),
    ...cuffs,
    ...shoulders,
    ...hands,
    ...shoes,
  );

  const [pull, sway, twist, crouch] = [still(), still(), still(), still()];
  const [lookX, lookY] = [still(), still(0.5)];
  /** Where the hand on the line is: ahead, up and to the side. */
  const grip = [still(0.44), still(1.5), still(-0.06)] as const;
  /** Each foot walks from one place to the next in small steps. */
  const feet = [
    { x: 0.13, z: 0.2, from: 0.2, to: 0.2, t: 1 },
    { x: -0.13, z: -0.2, from: -0.2, to: -0.2, t: 1 },
  ];
  const line = new Vector3();
  const out = new Vector3();
  let time = 0;
  let wound = 0;
  let work = 0;

  return {
    group,
    /** Where the line leaves the hand, in the same space as `group`. */
    line,
    /** Where it comes off the reel. */
    out,
    /**
     * `kite` is where the kite is, seen from this person. `effort` goes from 0,
     * holding on, to 1, a hard pull.
     */
    step(kite: Vector3, effort: number, wind: number, dt: number) {
      time += dt;
      // Short pulls one after the other, stronger when there is work to do.
      work += dt * (3.6 + effort * 3.4);
      const tug = Math.max(0, Math.sin(work)) ** 1.6;
      const force = 0.08 + 0.52 * tug + effort * (0.35 + 0.2 * tug);
      spring(pull, force, 1.7, 0.75, dt);
      const aside = Math.atan2(kite.x, kite.z);
      const up = Math.atan2(kite.y - 1.6, Math.hypot(kite.x, kite.z));
      spring(twist, aside * 0.45 - pull.value * 0.28, 1.1, 0.8, dt);
      spring(sway, aside * 0.1 + Math.sin(time * 0.9) * 0.012, 0.9, 0.8, dt);
      spring(crouch, effort * 0.07 + tug * 0.012, 1.4, 0.7, dt);
      spring(lookX, Math.max(-1, Math.min(1, aside * 0.62)), 1.6, 0.85, dt);
      spring(lookY, Math.max(0, Math.min(0.75, up * 0.62)), 1.6, 0.85, dt);
      const p = pull.value;
      spring(grip[0], 0.5 - p * 0.42, 2.6, 0.7, dt);
      spring(grip[1], 1.56 - p * 0.2, 2.6, 0.7, dt);
      spring(grip[2], -0.05 - p * 0.14 + aside * 0.22, 2.2, 0.75, dt);
      // Line runs out when the pull ends and comes back with it.
      wound += pull.speed * dt * 9 + (wind - 4.8) * dt * 0.5;
      // A hard pull makes one foot step back, later it comes forward again.
      const walk = 0.1 * Math.sin(time * 0.7);
      const wanted = [0.2 + walk - effort * 0.1, -0.2 + walk - effort * 0.2];
      feet.forEach((foot, i) => {
        const other = feet[1 - i]!;
        if (foot.t >= 1 && other.t >= 1 && Math.abs(wanted[i]! - foot.z) > 0.08)
          Object.assign(foot, { from: foot.z, to: wanted[i], t: 0 });
        if (foot.t >= 1) return;
        foot.t = Math.min(1, foot.t + dt * 2.6);
        const soft = foot.t * foot.t * (3 - 2 * foot.t);
        foot.z = foot.from + (foot.to - foot.from) * soft;
      });
    },
    draw(wind: number) {
      const p = pull.value;
      const [front, back] = feet as [(typeof feet)[0], (typeof feet)[0]];
      const lean = 0.03 + p * 0.3;
      const hips = v(
        sway.value,
        0.895 - crouch.value - p * 0.025,
        (front.z + back.z) / 2 - 0.02 - p * 0.05,
      );
      const spine = v(0, Math.cos(lean), -Math.sin(lean));
      const ahead = v(0, Math.sin(lean), Math.cos(lean));
      const across = v(Math.cos(twist.value), 0, -Math.sin(twist.value));
      const wide = v(
        Math.cos(twist.value * 0.4),
        0,
        -Math.sin(twist.value * 0.4),
      );
      const spot = (up: number, forward = 0, side = 0) =>
        hips
          .clone()
          .addScaledVector(spine, up)
          .addScaledVector(ahead, forward)
          .addScaledVector(across, side);

      const [low, belly, chest, throat] = [
        hips.clone().add(v(0, -0.15, 0.004)),
        spot(0.16, 0.014),
        spot(0.4, 0.004),
        spot(0.575, 0.0),
      ];
      const turned = new Vector3();
      torso.set(
        (t, into) => {
          // A smooth line through hips, belly, chest and throat.
          const s = 1 - t;
          into
            .copy(low)
            .multiplyScalar(s * s * s)
            .addScaledVector(belly, 3 * s * s * t)
            .addScaledVector(chest, 3 * s * t * t)
            .addScaledVector(throat, t * t * t);
        },
        (t) => blend(TORSO, t),
        turned.copy(wide).lerp(across, 0.6),
        (t, angle) =>
          // Folds at the waist, and the wind in the loose cloth of the back.
          0.018 * Math.sin(t * 34 + Math.sin(angle * 2) * 2) * (1 - t) +
          0.02 *
            Math.max(0, -Math.sin(angle)) *
            Math.sin(time * 9 + t * 11 + angle * 2) *
            Math.min(1, wind / 7) *
            (1 - t),
      );
      const crownAt = spot(0.672, 0.022);
      neck.set(
        (t, into) => into.lerpVectors(spot(0.5, 0.0), crownAt, t),
        () => [0.05, 0.053],
        across,
      );
      face.position.copy(crownAt).addScaledVector(spine, 0.045);
      face.rotation.set(-lookY.value - lean * 0.4, lookX.value, 0, "YXZ");
      hood.position.copy(spot(0.535, -0.022));
      hood.rotation.set(Math.PI / 2 - lean + 0.42, 0, -twist.value);

      // The hand on the line, and the one that holds the reel at the hip.
      const targets = [
        spot(0.13 + p * 0.03, 0.27 - p * 0.05, 0.2),
        v(grip[2].value, grip[1].value, grip[0].value + hips.z),
      ];
      const poles = [v(0.75, -0.7, -0.5), v(-0.95, -0.55, -0.25)];
      arms.forEach((arm, i) => {
        const side = i ? -1 : 1;
        const shoulder = spot(0.445, -0.005, side * 0.158);
        const { joint, end } = jointOf(
          shoulder,
          targets[i]!,
          0.285,
          0.27,
          poles[i]!,
        );
        const [elbow, wrist] = [v(0, 0, 0).copy(joint), v(0, 0, 0).copy(end)];
        const bend =
          1 -
          Math.abs(
            elbow
              .clone()
              .sub(shoulder)
              .normalize()
              .dot(wrist.clone().sub(elbow).normalize()),
          );
        arm.set(
          over(shoulder, elbow, wrist),
          (t) => blend(ARM, t),
          across,
          (t, angle) =>
            // The cloth folds where the arm bends, and bags above the cuff.
            (0.03 + bend * 0.05) *
              Math.exp(-(((t - 0.52) / 0.14) ** 2)) *
              Math.sin(t * 120 + Math.cos(angle) * 1.5) +
            0.035 *
              Math.exp(-(((t - 0.88) / 0.07) ** 2)) *
              Math.sin(t * 150 + angle),
        );
        const way = wrist.clone().sub(elbow).normalize();
        shoulders[i]!.position.copy(shoulder);
        const palm = hands[i]!;
        palm.position.copy(wrist).addScaledVector(way, -0.004);
        aim(palm, way, i ? v(0.25, 0.9, 0.3) : v(0, 1, 0.1));
        cuffs[i]!.position.copy(wrist).addScaledVector(way, -0.012);
        aim(cuffs[i]!, way, v(0, 1, 0));
        const hold = v(0, -0.012, 0.058).applyQuaternion(palm.quaternion);
        if (i) line.copy(palm.position).add(hold);
        else {
          spool.position.copy(palm.position).add(hold);
          spool.quaternion.copy(palm.quaternion);
          // The hand is at one end of the bar, the spool beside it.
          spool.position.add(v(0.11, 0, 0).applyQuaternion(palm.quaternion));
          turn.rotation.x = wound;
          out
            .copy(spool.position)
            .add(v(0, 0.05, 0.03).applyQuaternion(palm.quaternion));
        }
      });

      legs.forEach((leg, i) => {
        const foot = feet[i]!;
        const lift = foot.t < 1 ? Math.sin(foot.t * Math.PI) * 0.07 : 0;
        // The heel at the back comes up when the weight goes forward.
        const tip = i ? Math.max(0, 0.22 - p * 0.45) + lift * 2 : lift * 3;
        const ankle = v(foot.x, 0.085 + lift + Math.sin(tip) * 0.12, foot.z);
        const hip = hips.clone().add(v((i ? -1 : 1) * 0.082, -0.03, 0));
        const { joint, end } = jointOf(
          hip,
          ankle,
          0.42,
          0.42,
          v(i ? -0.25 : 0.25, 0, 1),
        );
        const knee = v(0, 0, 0).copy(joint);
        leg.set(
          over(hip, knee, v(0, 0, 0).copy(end), 0.34),
          (t) => blend(LEG, t),
          wide,
          (t, angle) =>
            0.03 *
              Math.exp(-(((t - 0.52) / 0.09) ** 2)) *
              Math.sin(t * 130 + Math.cos(angle)) +
            // Trousers stand in folds on the shoes and flap a little.
            0.045 *
              Math.exp(-(((t - 0.93) / 0.07) ** 2)) *
              Math.sin(t * 140 + angle) +
            0.03 * t * t * Math.sin(time * 11 + t * 8 + angle) * (wind / 9),
        );
        const boot = shoes[i]!;
        boot.position.set(
          foot.x,
          lift + Math.sin(tip) * 0.11,
          foot.z + 0.02 + (1 - Math.cos(tip)) * 0.1,
        );
        boot.rotation.set(tip, i ? -0.3 : 0.22, 0, "YXZ");
      });
    },
  };
}

const [basis, x, y] = [new Matrix4(), new Vector3(), new Vector3()];
/** Turns something so that its z points along `way` and its y towards `up`. */
function aim(
  part: Group | ReturnType<typeof solid>,
  way: Vector3,
  up: Vector3,
) {
  x.crossVectors(up, way).normalize();
  y.crossVectors(way, x);
  part.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, way));
}

/** A round hill with grass that bends in the wind. */
export function hill(radius: number, blades: number) {
  const group = new Group();
  const high = (far: number) => -0.16 * (far / radius) ** 2.4;
  const ground = solid(
    new LatheGeometry(
      [
        ...Array.from({ length: 25 }, (_, i) => {
          const far = (i / 24) * radius;
          return new Vector2(far, high(far));
        }),
        new Vector2(radius * 0.96, -0.2),
        new Vector2(radius * 0.8, -0.24),
        new Vector2(0, -0.26),
      ].toReversed(),
      72,
    ),
    paint("#ffffff", 0.95, {
      map: picture(512, (c) => {
        const shade = c.createLinearGradient(0, 0, 0, 512);
        shade.addColorStop(0, "#3f7d22");
        shade.addColorStop(0.72, "#2c6420");
        shade.addColorStop(0.9, "#1b3f18");
        shade.addColorStop(1, "#15280f");
        c.fillStyle = shade;
        c.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 9000; i++) {
          c.fillStyle = i % 2 ? "#b9e05a14" : "#0a1f0a26";
          c.fillRect(Math.random() * 512, Math.random() * 512, 2, 6);
        }
      }),
    }),
  );
  ground.castShadow = false;
  const blade = new BufferGeometry();
  blade.setAttribute(
    "position",
    new Float32BufferAttribute(
      [-1, 0, 0, 1, 0, 0, -0.7, 0.5, 0.06, 0.7, 0.5, 0.06, 0, 1, 0.22],
      3,
    ),
  );
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  blade.computeVertexNormals();
  const grass = new InstancedMesh(
    blade,
    paint("#ffffff", 0.8, { side: DoubleSide }),
    blades,
  );
  grass.receiveShadow = true;
  const all = Array.from({ length: blades }, () => {
    const [far, angle] = [
      Math.sqrt(Math.random()) * radius * 0.985,
      Math.random() * 2 * Math.PI,
    ];
    return {
      at: v(Math.cos(angle) * far, high(far) - 0.004, Math.sin(angle) * far),
      turn: Math.random() * Math.PI,
      size: v(0.0045 + Math.random() * 0.003, 0.05 + Math.random() * 0.06, 1),
      late: Math.random(),
    };
  });
  const tint = new Color();
  all.forEach((_, i) =>
    grass.setColorAt(
      i,
      tint.setHSL(
        0.24 + Math.random() * 0.06,
        0.6 + Math.random() * 0.15,
        0.1 + Math.random() * 0.12,
      ),
    ),
  );
  group.add(ground, grass);
  const [matrix, lean, spin] = [
    new Matrix4(),
    new Quaternion(),
    new Quaternion(),
  ];
  const [side, up] = [v(0, 0, 1), v(0, 1, 0)];
  return {
    group,
    draw(time: number, wind: number) {
      all.forEach(({ at, turn, size, late }, i) => {
        // Gusts run over the hill as waves.
        const wave = Math.sin(at.x * 3.4 + time * wind * 0.75 + late);
        lean.setFromAxisAngle(side, wind * (0.055 + 0.035 * wave));
        spin.setFromAxisAngle(up, turn);
        grass.setMatrixAt(i, matrix.compose(at, lean.multiply(spin), size));
      });
      grass.instanceMatrix.needsUpdate = true;
    },
  };
}

/** A line of thread between two points that sags by `slack`. */
export function thread(rings: number, radius: number) {
  const { mesh, set } = sleeve(
    paint("#f4ffd6", 0.5, { emissive: "#dff0a8", emissiveIntensity: 0.35 }),
    rings,
    5,
  );
  const across = v(0, 0, 1);
  mesh.receiveShadow = false;
  return {
    mesh,
    set(from: Vector3, to: Vector3, slack: number) {
      set(
        (t, into) => {
          into.lerpVectors(from, to, t);
          into.y -= Math.sin(t * Math.PI) * slack;
        },
        () => [radius, radius],
        across,
      );
    },
  };
}
