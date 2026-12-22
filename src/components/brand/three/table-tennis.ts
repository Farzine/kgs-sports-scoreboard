import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Shape,
  SphereGeometry,
} from "three";
import { flight, spring, throwTo, type Spring, type Vec } from "@/lib/physics";
import { loft, paint, picture, solid } from "./parts";
import type { Build } from "./stage";

/** ITTF measures in metres. */
export const TABLE = { long: 2.74, wide: 1.525, high: 0.76, net: 0.1525 };
const BALL = 0.02;
/** A ball dropped from 30 cm has to come back to 24 cm or more. */
const BOUNCE = 0.9;
/** What the table leaves of the speed along it. */
const SLIDE = 0.86;
/** Where the players hit the ball, behind the end of the table. */
const REACH = TABLE.long / 2 + 0.16;

export function paddle() {
  const outline = new Shape();
  outline.absellipse(0, 0, 0.0755, 0.079, -0.42 * Math.PI, 1.42 * Math.PI);
  outline.lineTo(-0.014, -0.088);
  outline.lineTo(0.014, -0.088);
  outline.closePath();
  const sheet = (depth: number, z: number, color: string, rough: number) => {
    const part = solid(
      new ExtrudeGeometry(outline, {
        depth,
        bevelSize: 0.0006,
        bevelThickness: 0.0006,
        bevelSegments: 2,
        curveSegments: 48,
      }),
      paint(color, rough),
    );
    part.position.z = z;
    return part;
  };
  const group = new Group();
  const wood = paint("#d9b27c", 0.55);
  // Five plies between two sheets of rubber.
  group.add(
    sheet(0.006, -0.003, "#d9b27c", 0.6),
    sheet(0.0034, 0.0034, "#d3151f", 0.42),
    sheet(0.0034, -0.0068, "#222327", 0.42),
  );
  const handle = solid(
    loft(
      [
        [0.072, 0, 0.013, 0.01],
        [0.1, 0, 0.0135, 0.011],
        [0.15, 0, 0.0145, 0.0115],
        [0.176, 0, 0.017, 0.012],
        [0.18, 0, 0.015, 0.0105],
      ],
      2.6,
    ),
    wood,
  );
  handle.rotation.z = -Math.PI / 2;
  group.add(handle);
  return group;
}

export const ballMesh = () =>
  solid(new SphereGeometry(BALL, 32, 24), paint("#fbfcff", 0.45));

function table() {
  const group = new Group();
  const { long, wide, high, net } = TABLE;
  const top = picture(1024, (c) => {
    c.fillStyle = "#24262b";
    c.fillRect(0, 0, 1024, 1024);
    c.fillStyle = "#f4f9ff";
    // 2 cm at the edges and 3 mm down the middle.
    const [x, y] = [(0.02 / long) * 1024, (0.02 / wide) * 1024];
    c.fillRect(0, 0, x, 1024);
    c.fillRect(1024 - x, 0, x, 1024);
    c.fillRect(0, 0, 1024, y);
    c.fillRect(0, 1024 - y, 1024, y);
    c.fillRect(0, 511, 1024, 2.5);
  });
  const dark = paint("#c0141d", 0.45);
  const board = solid(new BoxGeometry(long, 0.025, wide), [
    dark,
    dark,
    paint("#ffffff", 0.55, { map: top }),
    dark,
    dark,
    dark,
  ]);
  board.position.y = high - 0.0125;
  const mesh = picture(512, (c) => {
    c.strokeStyle = "#dfe9f5";
    c.lineWidth = 1.4;
    for (let i = 0; i <= 512; i += 8) {
      c.moveTo(i, 0);
      c.lineTo(i, 512);
    }
    for (let i = 0; i <= 512; i += 42) {
      c.moveTo(0, i);
      c.lineTo(512, i);
    }
    c.stroke();
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, 512, 48);
  });
  const cloth = solid(
    new BoxGeometry(0.004, net, wide + 0.305),
    paint("#ffffff", 0.9, { map: mesh, transparent: true }),
  );
  cloth.position.y = high + net / 2;
  group.add(board, cloth);
  const metal = paint("#3a3d43", 0.35, { metalness: 0.7 });
  // The red floor of a tournament hall.
  const floor = solid(
    new CylinderGeometry(1.8, 1.8, 0.03, 96),
    paint("#7d1216", 0.85),
  );
  floor.scale.z = 0.7;
  floor.position.y = -0.016;
  floor.castShadow = false;
  group.add(floor);
  for (const side of [-1, 1]) {
    const post = solid(
      new CylinderGeometry(0.007, 0.007, net + 0.03, 16),
      metal,
    );
    post.position.set(0, high + net / 2 - 0.01, (side * (wide + 0.305)) / 2);
    group.add(post);
    const beam = solid(new BoxGeometry(long * 0.8, 0.05, 0.03), dark);
    beam.position.set(0, high - 0.05, side * 0.6);
    group.add(beam);
    for (const x of [-1, 1]) {
      const leg = solid(new BoxGeometry(0.05, high - 0.05, 0.05), metal);
      leg.position.set(x * 0.98, (high - 0.05) / 2, side * 0.56);
      group.add(leg);
    }
  }
  return group;
}

export interface Shot {
  /** From the bat to the table. */
  out: { from: Vec; speed: Vec; time: number };
  /** From the table to the other bat. */
  up: { from: Vec; speed: Vec; time: number };
  /** Where the other player meets the ball. */
  end: Vec;
}

/** A legal shot from `from`: over the net, on the other half, then up. */
export function shot(from: Vec, random: () => number): Shot {
  const way = -Math.sign(from.x);
  const land = {
    x: way * (0.7 + random() * 0.35),
    y: TABLE.high + BALL,
    z: (random() - 0.5) * 0.85,
  };
  const time = 0.42 + random() * 0.08;
  const speed = throwTo(from, land, time);
  const fall = flight(from, speed, time - 1e-4).y - land.y;
  const up = {
    x: speed.x * SLIDE,
    y: (fall / 1e-4) * BOUNCE,
    z: speed.z * SLIDE,
  };
  const rest = (way * REACH - land.x) / up.x;
  return {
    out: { from, speed, time },
    up: { from: land, speed: up, time: rest },
    end: flight(land, up, rest),
  };
}

/** A rally that never ends: every ball obeys gravity and the table. */
export const tableTennisShow: Build = (scene) => {
  const ball = ballMesh();
  scene.add(table(), ball);
  const start = { x: -REACH, y: 0.95, z: 0.1 };
  const players = [-1, 1].map((side) => {
    const mesh = paddle();
    const holder = new Group();
    // The blade faces the net, the handle points down to the player.
    // One plays with the red side, the other with the black one.
    mesh.rotation.set(0, Math.PI / 2, 0);
    holder.add(mesh);
    scene.add(holder);
    return {
      side,
      holder,
      x: { value: side * REACH, speed: 0 } as Spring,
      y: { value: 0.95, speed: 0 } as Spring,
      z: { value: side === -1 ? 0.1 : 0, speed: 0 } as Spring,
      goal: { x: side * REACH, y: 0.95, z: side === -1 ? 0.1 : 0 },
    };
  });
  let now = shot(start, Math.random);
  let part: "out" | "up" = "out";
  let time = 0;
  const receiver = () => players[now.end.x < 0 ? 0 : 1]!;
  receiver().goal = now.end;

  return {
    camera: {
      from: [1.5, 2.5, 4.4],
      at: [0, 0.55, 0],
      width: 3.9,
      height: 2.35,
    },
    rim: "#ffd9d2",
    step(dt) {
      time += dt;
      if (time >= now[part].time) {
        time -= now[part].time;
        if (part === "out") part = "up";
        else {
          const hitter = receiver();
          // Through the ball, then back to the middle.
          hitter.x.speed = -hitter.side * 3.4;
          hitter.goal = { x: hitter.side * (REACH + 0.1), y: 0.93, z: 0 };
          now = shot(now.end, Math.random);
          part = "out";
          receiver().goal = now.end;
        }
      }
      for (const player of players) {
        spring(player.x, player.goal.x, 2.6, 0.8, dt);
        spring(player.y, player.goal.y, 2.4, 0.95, dt);
        spring(player.z, player.goal.z, 2.4, 0.95, dt);
      }
    },
    draw() {
      const { from, speed } = now[part];
      const at = flight(from, speed, time);
      ball.position.set(at.x, at.y, at.z);
      for (const { holder, side, x, y, z } of players) {
        holder.position.set(x.value + side * (BALL + 0.008), y.value, z.value);
        // The wrist follows the ball across the table.
        holder.rotation.set(
          side * (0.9 + z.value * 0.8),
          z.value * side * 0.5,
          -side * 0.12 - x.speed * 0.06,
        );
      }
    },
  };
};
