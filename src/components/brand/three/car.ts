import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  Vector2,
} from "three";
import { spring, type Spring } from "@/lib/physics";
import { loft, paint, picture, solid } from "./parts";
import type { Build } from "./stage";

/** Measures of a real sports car, in metres. It looks along +x. */
const AXLES = [1.32, -1.3] as const;
const TRACK = 0.885;
const WHEEL = 0.34;

function wheel() {
  const rubber = paint("#121110", 0.85);
  const metal = paint("#d8d4cc", 0.25, { metalness: 0.95 });
  const steel = paint("#6b6864", 0.4, { metalness: 0.9 });
  const spinning = new Group();
  // Flat tread, round shoulders, 24 cm wide.
  const tyre = new LatheGeometry(
    [
      [0.22, -0.115],
      [0.3, -0.12],
      [0.33, -0.1],
      [WHEEL, -0.07],
      [WHEEL, 0.07],
      [0.33, 0.1],
      [0.3, 0.12],
      [0.22, 0.115],
    ].map(([x, y]) => new Vector2(x, y)),
    64,
  );
  const barrel = new LatheGeometry(
    [
      [0.2, -0.1],
      [0.2, 0.09],
      [0.225, 0.118],
      [0.235, 0.108],
      [0.235, 0.09],
    ].map(([x, y]) => new Vector2(x, y)),
    64,
  );
  spinning.add(solid(tyre, rubber), solid(barrel, metal));
  const spoke = new Shape(
    [
      [-0.034, 0.03],
      [0.034, 0.03],
      [0.017, 0.215],
      [-0.017, 0.215],
    ].map(([x, y]) => new Vector2(x, y)),
  );
  const cut = {
    depth: 0.022,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    bevelSegments: 2,
  };
  for (let i = 0; i < 10; i++) {
    const arm = solid(new ExtrudeGeometry(spoke, cut), metal);
    arm.rotation.set(-Math.PI / 2, 0, 0);
    const holder = new Group();
    holder.add(arm);
    holder.rotation.y = (i * Math.PI) / 5;
    holder.position.y = 0.07;
    spinning.add(holder);
  }
  const hub = solid(new CylinderGeometry(0.045, 0.055, 0.05, 24), metal);
  hub.position.y = 0.09;
  spinning.add(hub);
  // The brake does not turn with the wheel.
  const disc = solid(new CylinderGeometry(0.17, 0.17, 0.02, 48), steel);
  disc.position.y = 0.02;
  const caliper = solid(
    new BoxGeometry(0.09, 0.05, 0.16),
    paint("#1fd6ff", 0.4),
  );
  caliper.position.set(0.13, 0.03, 0);
  const group = new Group();
  group.add(spinning, disc, caliper);
  return { group, spinning };
}

export function car() {
  const colour = paint("#f0107a", 0.28, {
    metalness: 0.55,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
  const black = paint("#0e0c0b", 0.5);
  const glass = paint("#0a0d12", 0.08, { clearcoat: 1 });
  const lamp = paint("#ffffff", 0.2, {
    emissive: "#e8fbff",
    emissiveIntensity: 1.6,
  });
  const red = paint("#3a0503", 0.3, {
    emissive: "#ff2412",
    emissiveIntensity: 0.9,
  });
  const body = new Group();
  const box = (
    size: [number, number, number],
    at: [number, number, number],
    material = black,
    turn = 0,
  ) => {
    const part = solid(new BoxGeometry(...size), material);
    part.position.set(...at);
    part.rotation.z = turn;
    body.add(part);
    return part;
  };

  // Shell: low nose, hips over the rear wheels, short tail.
  body.add(
    solid(
      loft(
        [
          [-2.2, 0.62, 0.12, 0.7],
          [-2.14, 0.6, 0.26, 0.86],
          [-1.75, 0.57, 0.33, 0.92],
          [-1.25, 0.55, 0.35, 0.935],
          [-0.5, 0.51, 0.33, 0.93],
          [0.3, 0.49, 0.31, 0.915],
          [1.0, 0.48, 0.3, 0.92],
          [1.45, 0.46, 0.27, 0.92],
          [1.95, 0.41, 0.2, 0.86],
          [2.2, 0.36, 0.12, 0.7],
          [2.27, 0.34, 0.05, 0.5],
        ],
        4.2,
        140,
        96,
      ),
      colour,
    ),
  );
  // Glasshouse with the painted roof laid over it.
  body.add(
    solid(
      loft(
        [
          [-1.85, 0.74, 0.08, 0.5],
          [-1.4, 0.76, 0.24, 0.62],
          [-0.8, 0.77, 0.4, 0.68],
          [-0.25, 0.77, 0.455, 0.7],
          [0.15, 0.76, 0.43, 0.7],
          [0.6, 0.72, 0.29, 0.7],
          [1.15, 0.66, 0.08, 0.62],
        ],
        2.7,
        100,
        72,
      ),
      glass,
    ),
    solid(
      loft(
        [
          [-1.95, 0.83, 0.02, 0.44],
          [-1.45, 0.985, 0.025, 0.46],
          [-0.85, 1.155, 0.03, 0.47],
          [-0.3, 1.225, 0.028, 0.47],
          [0.12, 1.2, 0.014, 0.46],
        ],
        4,
        60,
      ),
      colour,
    ),
  );
  for (const side of [-1, 1]) {
    // Pillar behind the door, sill, mirror, door line and handle.
    const pillar = solid(
      loft(
        [
          [-1.7, 0.8, 0.07, 0.05],
          [-1.2, 0.9, 0.12, 0.06],
          [-0.75, 1.03, 0.09, 0.05],
          [-0.5, 1.13, 0.03, 0.04],
        ],
        3,
      ),
      colour,
    );
    pillar.position.z = 0.57 * side;
    pillar.rotation.x = -0.12 * side;
    body.add(pillar);
    box([1.75, 0.1, 0.06], [0, 0.2, 0.89 * side]);
    const mirror = solid(
      loft([
        [0.4, 0.89, 0.03, 0.05],
        [0.46, 0.89, 0.06, 0.11],
        [0.58, 0.88, 0.03, 0.07],
      ]),
      colour,
    );
    mirror.position.z = 0.79 * side;
    body.add(mirror);
    for (const x of [-0.42, 0.72])
      box([0.008, 0.36, 0.01], [x, 0.56, 0.924 * side], black, 0.05);
    box([0.14, 0.018, 0.02], [-0.25, 0.66, 0.925 * side]);
    // Intake in front of the rear wheel.
    box([0.26, 0.09, 0.03], [-0.7, 0.42, 0.918 * side], black, 0.12);
    // Lights.
    const light = solid(new SphereGeometry(1, 32, 20), lamp);
    light.scale.set(0.19, 0.03, 0.09);
    light.position.set(1.9, 0.592, 0.62 * side);
    light.rotation.set(0.12 * side, 0.45 * side, -0.24);
    body.add(light);
    box([0.03, 0.05, 0.5], [-2.19, 0.7, 0.5 * side], red);
    // Dark openings behind the wheels.
    for (const x of AXLES) {
      const arch = solid(new CylinderGeometry(0.39, 0.39, 0.2, 64), black);
      arch.rotation.x = Math.PI / 2;
      arch.position.set(x, 0.37, 0.845 * side);
      body.add(arch);
    }
    // Wing posts.
    box([0.1, 0.16, 0.025], [-1.98, 0.92, 0.5 * side]);
  }
  const wing = solid(
    loft(
      [
        [-2.16, 1.02, 0.008, 0.76],
        [-2.04, 1.0, 0.018, 0.78],
        [-1.88, 0.985, 0.008, 0.76],
      ],
      6,
    ),
    colour,
  );
  // Splitter, mouth and diffuser follow the round nose and tail.
  const lip = solid(new CylinderGeometry(1, 1, 0.025, 72), black);
  lip.scale.set(0.5, 1, 0.8);
  lip.position.set(1.86, 0.19, 0);
  const mouth = solid(new SphereGeometry(1, 40, 24), black);
  mouth.scale.set(0.12, 0.075, 0.5);
  mouth.position.set(2.19, 0.33, 0);
  body.add(wing, lip, mouth);
  box([0.4, 0.14, 1.4], [-2.0, 0.3, 0], black, -0.25);

  const group = new Group();
  // Neon tubes under the sills. They light the road, not the body.
  const glow = new Mesh(
    new PlaneGeometry(5.6, 3.4),
    new MeshBasicMaterial({
      map: picture(256, (c) => {
        const light = c.createRadialGradient(128, 128, 20, 128, 128, 128);
        light.addColorStop(0, "#1fd6ff");
        light.addColorStop(0.45, "#1fa8ffb0");
        light.addColorStop(0.75, "#7a35ff50");
        light.addColorStop(1, "#7a35ff00");
        c.fillStyle = light;
        c.fillRect(0, 0, 256, 256);
      }),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.012;
  group.add(glow);
  const wheels = AXLES.flatMap((x) =>
    [-1, 1].map((side) => {
      const { group: corner, spinning } = wheel();
      const steer = new Group();
      corner.rotation.x = (side * Math.PI) / 2;
      steer.add(corner);
      steer.position.set(x, WHEEL, TRACK * side);
      group.add(steer);
      return { steer, spinning, side, front: x > 0 };
    }),
  );
  group.add(body);
  return { group, body, wheels, brakes: red, glow };
}

const ROAD = 5.4;

function road() {
  const map = picture(1024, (c) => {
    c.fillStyle = "#1b1826";
    c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 40_000; i++) {
      c.fillStyle = i % 2 ? "#ffffff12" : "#00000030";
      c.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
    }
    c.fillStyle = "#eef6ff";
    // Lane marks repeat twice, so the picture can run on without a seam.
    for (const x of [120, 632]) {
      c.fillRect(x, 292, 270, 13);
      c.fillRect(x, 720, 270, 13);
    }
  });
  map.wrapS = map.wrapT = RepeatWrapping;
  const ground = solid(
    new CircleGeometry(ROAD / 2, 96),
    // Wet asphalt, as after rain.
    paint("#ffffff", 0.42, { map, clearcoat: 0.6, clearcoatRoughness: 0.35 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;
  const edge = solid(
    new CylinderGeometry(ROAD / 2, ROAD / 2, 0.08, 96, 1, true),
    paint("#1fd6ff", 0.5, { emissive: "#1fd6ff", emissiveIntensity: 0.35 }),
  );
  edge.position.y = -0.041;
  return { ground, edge, map };
}

/** A car at speed: it accelerates, brakes and changes lanes on its springs. */
export const carShow: Build = (scene) => {
  const { group, body, wheels, brakes, glow } = car();
  const { ground, edge, map } = road();
  scene.add(group, ground, edge);

  let speed = 12;
  let goal = 22;
  let lane = 0;
  let wish = 0;
  let next = 2;
  let way = 0;
  const sideways: Spring = { value: 0, speed: 0 };
  const heave: Spring = { value: 0, speed: 0 };
  const pitch: Spring = { value: 0, speed: 0 };
  const roll: Spring = { value: 0, speed: 0 };
  const change = () => {
    goal = 9 + Math.random() * 22;
    wish = lane = lane ? 0 : Math.random() < 0.5 ? -0.32 : 0.32;
    next = 2.2 + Math.random() * 1.8;
  };
  return {
    camera: {
      from: [5.6, 2.5, 6.4],
      at: [0, 0.42, 0],
      width: 5.5,
      height: 3.3,
    },
    rim: "#35d8ff",
    step(dt) {
      if ((next -= dt) < 0) change();
      // No road car speeds up or brakes harder than this.
      const push = Math.max(-9, Math.min(5, (goal - speed) * 1.6));
      speed += push * dt;
      way += speed * dt;
      const before = sideways.speed;
      spring(sideways, wish, 0.45, 0.9, dt);
      const pull = (sideways.speed - before) / dt;
      // The body leans away from every push. Bumps come faster with speed.
      spring(pitch, push * 0.0035, 1.6, 0.3, dt);
      spring(roll, pull * 0.02, 1.7, 0.3, dt);
      const bump = Math.sin(way * 1.7) * Math.sin(way * 0.61) * 0.006;
      spring(heave, bump, 1.9, 0.3, dt);
      brakes.emissiveIntensity = push < -1 ? 4 : 0.9;
      for (const { spinning, side } of wheels)
        // Rolling without slip: one turn for every 2πr of road.
        spinning.rotation.y = ((-side * way) / WHEEL) % (2 * Math.PI);
    },
    draw() {
      map.offset.x = (way / ROAD) % 1;
      group.position.z = sideways.value;
      const heading = Math.atan2(-sideways.speed, speed) * 1.5;
      group.rotation.y = heading;
      body.position.y = heave.value;
      // The tubes flicker a little with the engine.
      glow.material.opacity = 0.78 + Math.sin(way * 2.3) * 0.07;
      body.rotation.set(roll.value, 0, pitch.value);
      for (const { steer, front } of wheels)
        if (front) steer.rotation.y = heading * 2.5;
    },
    poke: change,
  };
};
