import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  DoubleSide,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { flight, spring, throwTo, type Spring, type Vec } from "@/lib/physics";
import { paint, picture, solid } from "./parts";
import type { Build } from "./stage";

const ORDER = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
];
/** Official measures in metres, from the middle outwards. */
const BULL = 0.00635;
const OUTER_BULL = 0.0159;
const TREBLE = [0.099, 0.107] as const;
const DOUBLE = [0.162, 0.17] as const;
const EDGE = 0.2255;
/** From the board to the line the player stands at. */
const OCHE = 2.37;
const SECTOR = Math.PI / 10;

/** A place on the board: number and distance from the middle. */
const target = (number: number, radius: number): Vec => {
  const angle = Math.PI / 2 - ORDER.indexOf(number) * SECTOR;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, z: 0 };
};

export function dartboard() {
  const board = new Group();
  const layers = {
    black: [] as BufferGeometry[],
    cream: [] as BufferGeometry[],
    violet: [] as BufferGeometry[],
    indigo: [] as BufferGeometry[],
  };
  const beds = [
    [OUTER_BULL, TREBLE[0]],
    TREBLE,
    [TREBLE[1], DOUBLE[0]],
    DOUBLE,
  ] as const;
  ORDER.forEach((_, i) => {
    const start = Math.PI / 2 - (i + 0.5) * SECTOR;
    beds.forEach(([inner, outer], bed) => {
      const ring = new RingGeometry(inner, outer, 8, 1, start, SECTOR);
      const scoring = bed % 2 === 1;
      const even = i % 2 === 0;
      layers[
        scoring ? (even ? "violet" : "indigo") : even ? "black" : "cream"
      ].push(ring);
    });
  });
  layers.indigo.push(new RingGeometry(BULL, OUTER_BULL, 40));
  layers.violet.push(new CircleGeometry(BULL, 32));
  const colours = {
    black: "#17141f",
    cream: "#e6d9bd",
    violet: "#8a4dff",
    indigo: "#3d1f9e",
  };
  for (const key of ["black", "cream", "violet", "indigo"] as const) {
    const bed = solid(mergeGeometries(layers[key]), paint(colours[key], 0.85));
    bed.position.z = 0.0002;
    board.add(bed);
  }

  const numbers = picture(1024, (c) => {
    c.fillStyle = "#100d17";
    c.fillRect(0, 0, 1024, 1024);
    c.fillStyle = "#f4f0ff";
    c.font = "600 74px 'Arial Narrow', Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (const number of ORDER) {
      const { x, y } = target(number, 0.199);
      c.fillText(
        String(number),
        512 + (x / EDGE) * 512,
        512 - (y / EDGE) * 512,
      );
    }
  });
  const front = solid(
    new CircleGeometry(EDGE, 96),
    paint("#ffffff", 0.8, { map: numbers }),
  );
  const back = solid(
    new CylinderGeometry(EDGE, EDGE, 0.038, 96, 1),
    paint("#0c0a12", 0.7),
  );
  back.rotation.x = Math.PI / 2;
  back.position.z = -0.0191;
  const rim = solid(
    new TorusGeometry(EDGE, 0.004, 12, 120),
    paint("#2a2438", 0.35, { metalness: 0.8 }),
  );

  // The wires that part the beds: the "spider".
  const wire = paint("#d9d6e4", 0.3, { metalness: 0.95 });
  const thin = 0.0007;
  const wires: BufferGeometry[] = [BULL, OUTER_BULL, ...TREBLE, ...DOUBLE].map(
    (radius) => new TorusGeometry(radius, thin, 6, 96).toNonIndexed(),
  );
  ORDER.forEach((_, i) => {
    const length = DOUBLE[1] - OUTER_BULL;
    wires.push(
      new BoxGeometry(thin * 2, length, thin * 2)
        .toNonIndexed()
        .translate(0, OUTER_BULL + length / 2, 0)
        .rotateZ((i + 0.5) * SECTOR),
    );
  });
  const spider = solid(mergeGeometries(wires), wire);
  spider.position.z = 0.0008;
  board.add(back, front, rim, spider);
  return board;
}

/** A steel-tip dart, 15 cm long. The tip is at 0, the flights are at +z. */
export function dart() {
  const steel = paint("#c9c7d6", 0.22, { metalness: 1 });
  const dark = paint("#1b1626", 0.4, { metalness: 0.4 });
  const flights = paint("#b794ff", 0.5, { side: DoubleSide });
  const group = new Group();
  const point = solid(new ConeGeometry(0.0011, 0.032, 12), steel);
  point.rotation.x = -Math.PI / 2;
  point.position.z = 0.016;
  // The grip: rings cut into the barrel.
  const barrel = Array.from({ length: 61 }, (_, i) => {
    const t = i / 60;
    const body = 0.0036 * Math.min(1, Math.sin(Math.PI * t) * 2.2 + 0.35);
    const ring = t > 0.2 && t < 0.8 && i % 4 < 2 ? 0.0004 : 0;
    return new Vector2(body - ring, t * 0.05);
  });
  const grip = solid(new LatheGeometry(barrel, 24), steel);
  grip.rotation.x = Math.PI / 2;
  grip.position.z = 0.031;
  const shaft = solid(new CylinderGeometry(0.0016, 0.0022, 0.05, 16), dark);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.105;
  group.add(point, grip, shaft);
  const outline = new Shape(
    [
      [0, 0],
      [0.018, 0.012],
      [0.02, 0.034],
      [0.013, 0.042],
      [0, 0.042],
    ].map(([x, y]) => new Vector2(x, y)),
  );
  for (let i = 0; i < 4; i++) {
    const vane = solid(new ShapeGeometry(outline), flights);
    vane.rotation.set(Math.PI / 2, 0, 0);
    const holder = new Group();
    holder.add(vane);
    holder.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
    holder.position.z = 0.112;
    group.add(holder);
  }
  return group;
}

const TURNS = [
  [target(20, 0.103), target(19, 0.103), { x: 0, y: 0, z: 0 }],
  [target(20, 0.103), target(20, 0.103), target(20, 0.166)],
  [target(18, 0.103), target(5, 0.13), target(16, 0.166)],
];
/** Real darts take 0.17 s, too fast to follow. This is slow motion. */
const PACE = 0.32;
const FLIGHT = 0.17;

/** A player throws three darts from the oche, then pulls them out. */
export const dartsShow: Build = (scene) => {
  scene.add(dartboard());
  const darts = [0, 1, 2].map(() => {
    const mesh = dart();
    mesh.visible = false;
    scene.add(mesh);
    return {
      mesh,
      time: -1,
      from: { x: 0, y: 0, z: 0 },
      speed: { x: 0, y: 0, z: 0 },
      end: { x: 0, y: 0, z: 0 },
      up: { value: 0, speed: 0 } as Spring,
      side: { value: 0, speed: 0 } as Spring,
    };
  });
  let turn = 0;
  let thrown = 0;
  let wait = 0.5;
  const ahead = new Vector3();

  const miss = () => (Math.random() + Math.random() - 1) * 0.011;
  const next = () => {
    if (thrown === 3) {
      for (const item of darts) item.time = -1;
      thrown = 0;
      turn++;
      wait = 0.7;
      return;
    }
    const item = darts[thrown]!;
    const aim = TURNS[turn % TURNS.length]![thrown]!;
    item.end = { x: aim.x + miss(), y: aim.y + miss(), z: -0.008 };
    item.from = { x: 0.32, y: 0.02, z: OCHE - 0.5 };
    item.speed = throwTo(item.from, item.end, FLIGHT);
    item.time = 0;
    thrown++;
    wait = thrown === 3 ? 3.2 : 1.15;
  };

  return {
    camera: {
      from: [0.62, 0.16, 1.05],
      at: [0, 0, 0],
      width: 0.5,
      height: 0.5,
    },
    rim: "#b794ff",
    step(dt) {
      if ((wait -= dt) < 0) next();
      for (const item of darts) {
        if (item.time < 0) continue;
        if (item.time < FLIGHT) {
          item.time += dt * PACE;
          if (item.time >= FLIGHT) {
            // The tail goes on when the tip has stopped.
            item.up.speed = -5;
            item.side.speed = (Math.random() - 0.5) * 5;
          }
        }
        spring(item.up, 0, 9, 0.07, dt);
        spring(item.side, 0, 9, 0.07, dt);
      }
    },
    draw() {
      for (const item of darts) {
        item.mesh.visible = item.time >= 0;
        if (item.time < 0) continue;
        const time = Math.min(item.time, FLIGHT);
        const at = flight(item.from, item.speed, time);
        const soon = flight(item.from, item.speed, time + 0.001);
        item.mesh.position.set(at.x, at.y, at.z);
        // Flights keep it in line with its path. +z is the tail.
        ahead.set(2 * at.x - soon.x, 2 * at.y - soon.y, 2 * at.z - soon.z);
        item.mesh.lookAt(ahead);
        item.mesh.rotateX(item.up.value);
        item.mesh.rotateY(item.side.value);
      }
    },
    poke: () => (wait = 0),
  };
};
