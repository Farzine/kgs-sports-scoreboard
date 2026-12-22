import {
  BoxGeometry,
  ConeGeometry,
  Group,
  LatheGeometry,
  SphereGeometry,
  SplineCurve,
  Vector2,
} from "three";
import { spring, type Spring } from "@/lib/physics";
import { loft, paint, picture, solid, type Slice } from "./parts";
import type { Build } from "./stage";

/** One square of a tournament board is 57 mm wide. */
const SQUARE = 0.057;

/** The turned foot of a Staunton piece, 38 mm wide. Units are centimetres. */
const FOOT = [
  [0, 0],
  [1.86, 0],
  [1.92, 0.1],
  [1.92, 0.42],
  [1.8, 0.58],
  [1.62, 0.66],
  [1.66, 0.8],
  [1.5, 1.02],
  [1.2, 1.24],
  [1.1, 1.4],
  [1.28, 1.48],
  [1.3, 1.6],
  [1.16, 1.7],
  [0, 1.72],
] as const;

/** A Staunton knight, 7 cm high, looking along +x. */
export function knight() {
  const wood = paint("#ead3a2", 0.38, {
    clearcoat: 0.7,
    clearcoatRoughness: 0.25,
  });
  const dark = paint("#3b2a17", 0.4, { clearcoat: 1 });
  const piece = new Group();
  const add = (
    geometry: Parameters<typeof solid>[0],
    at: [number, number, number] = [0, 0, 0],
    turn: [number, number, number] = [0, 0, 0],
    material = wood,
  ) => {
    const part = solid(geometry, material);
    part.position.set(...at);
    part.rotation.set(...turn);
    piece.add(part);
    return part;
  };

  add(
    new LatheGeometry(
      FOOT.map(([x, y]) => new Vector2(x, y)),
      72,
    ),
  );
  // Neck: wide at the chest, arched at the crest.
  add(
    loft([
      [0.06, 1.5, 1.12, 1.08],
      [0.1, 2.0, 1.2, 1.0],
      [0.02, 2.7, 1.14, 0.86],
      [-0.1, 3.5, 1.02, 0.74],
      [-0.02, 4.3, 0.9, 0.66],
      [0.24, 4.95, 0.7, 0.56],
      [0.5, 5.35, 0.24, 0.26],
    ]),
  );
  // Head: forehead, cheeks, a narrow nose and a blunt muzzle.
  add(
    loft(
      [
        [-0.2, 5.14, 0.2, 0.22],
        [0.08, 5.0, 0.6, 0.54],
        [0.55, 4.7, 0.84, 0.64],
        [1.05, 4.34, 0.72, 0.54],
        [1.55, 3.98, 0.54, 0.42],
        [1.95, 3.7, 0.5, 0.42],
        [2.2, 3.52, 0.4, 0.36],
        [2.3, 3.45, 0.16, 0.16],
      ],
      2.3,
    ),
  );
  for (const side of [-1, 1]) {
    add(new SphereGeometry(0.56, 40, 28), [0.42, 4.3, 0.3 * side]).scale.set(
      1.05,
      1.05,
      0.62,
    );
    // Ears, pointed and turned a little outwards.
    add(
      new ConeGeometry(0.26, 0.95, 24),
      [0.24, 5.78, 0.3 * side],
      [0.18 * side, 0, -0.12],
    ).scale.set(1, 1, 0.62);
    // Eye under its brow.
    add(
      new SphereGeometry(0.105, 24, 16),
      [0.9, 4.74, 0.53 * side],
      [0, 0, 0],
      dark,
    );
    add(
      new SphereGeometry(0.16, 24, 16),
      [0.86, 4.88, 0.48 * side],
      [0, 0, -0.6],
    ).scale.set(1.35, 0.5, 0.75);
    add(
      new SphereGeometry(0.07, 16, 12),
      [2.12, 3.72, 0.37 * side],
      [0, 0, -0.6],
      dark,
    ).scale.set(1.5, 0.8, 0.6);
    // The line of the mouth.
    add(
      new BoxGeometry(0.62, 0.035, 0.05),
      [1.86, 3.5, 0.4 * side],
      [0, 0.12 * side, -0.62],
      dark,
    );
  }
  // The mane is carved in locks down the back of the neck.
  const crest = [
    [0.42, 5.72],
    [-0.36, 5.4],
    [-0.88, 4.7],
    [-1.12, 3.7],
    [-1.12, 2.7],
    [-1.02, 1.9],
  ].map(([x, y]) => new Vector2(x, y));
  const line = new SplineCurve(crest);
  add(
    loft(
      Array.from({ length: 41 }, (_, i): Slice => {
        const { x, y } = line.getPoint(i / 40);
        const lock = Math.abs(Math.sin((i / 40) * Math.PI * 8)) ** 0.6;
        const thin = Math.min(1, (40 - i) / 6 + 0.25, i / 3 + 0.3);
        return [x, y, (0.3 + 0.12 * lock) * thin, (0.2 + 0.1 * lock) * thin];
      }),
      2,
      200,
    ),
  );
  // The foot fills three quarters of a square, as the rules ask.
  piece.scale.setScalar(0.0115);
  return piece;
}

const SIZE = 4;
/** The middle of a square, counted from a corner of the board. */
const place = (square: number) => (square - (SIZE - 1) / 2) * SQUARE;

function board() {
  const top = picture(1024, (c) => {
    const cell = 1024 / SIZE;
    for (let x = 0; x < SIZE; x++)
      for (let y = 0; y < SIZE; y++) {
        const light = (x + y) % 2 === 0;
        c.fillStyle = light ? "#c9ad7c" : "#4a3220";
        c.fillRect(x * cell, y * cell, cell, cell);
        // Wood grain.
        for (let i = 0; i < 26; i++) {
          c.fillStyle = light ? "#7a5a3014" : "#00000024";
          c.fillRect(x * cell, (y + Math.random()) * cell, cell, 1.5);
        }
      }
  });
  const wide = SIZE * SQUARE;
  const edge = paint("#2c1c10", 0.5, { clearcoat: 0.5 });
  const group = new Group();
  const frame = solid(new BoxGeometry(wide + 0.02, 0.014, wide + 0.02), edge);
  frame.position.y = -0.0075;
  const squares = solid(new BoxGeometry(wide, 0.001, wide), [
    edge,
    edge,
    paint("#ffffff", 0.45, { map: top, clearcoat: 0.4 }),
    edge,
    edge,
    edge,
  ]);
  squares.position.y = -0.0005;
  group.add(frame, squares);
  return group;
}

const JUMPS = [-2, -1, 1, 2].flatMap((x) =>
  [-2, -1, 1, 2]
    .filter((y) => Math.abs(x) !== Math.abs(y))
    .map((y) => [x, y] as const),
);

/** A knight that only makes legal moves, and rocks when it is put down. */
export const knightShow: Build = (scene) => {
  const piece = knight();
  scene.add(piece, board());

  let at: readonly [number, number] = [1, 2];
  let to = at;
  let before = at;
  let moved = 1;
  let wait = 0;
  const rock: Spring = { value: 0, speed: 0 };
  let facing = -0.5;
  let look = facing;

  const move = () => {
    if (moved < 1) return;
    // Not over the edge and, if it can, not straight back.
    const choices = JUMPS.map(([x, y]) => [at[0] + x, at[1] + y] as const)
      .filter((next) => next.every((value) => value >= 0 && value < SIZE))
      .filter(([x, y]) => x !== before[0] || y !== before[1]);
    before = at;
    to = choices[Math.floor(Math.random() * choices.length)] ?? before;
    look = Math.max(-1.1, Math.min(0.5, facing + (Math.random() - 0.5) * 0.8));
    moved = 0;
    wait = 0;
  };

  return {
    camera: {
      from: [0.04, 0.15, 0.42],
      at: [0, 0.022, 0],
      width: 0.36,
      height: 0.2,
    },
    rim: "#ffe9bd",
    step(dt) {
      if (moved < 1) {
        moved = Math.min(1, moved + dt / 0.75);
        if (moved === 1) {
          at = to;
          // Put down, not dropped: the weight in the foot rights it.
          rock.speed += 1.6;
        }
      } else if ((wait += dt) > 1.7) move();
      spring(rock, 0, 3.2, 0.16, dt);
      facing += (look - facing) * 4 * dt;
    },
    draw() {
      const part = moved * moved * (3 - 2 * moved);
      const [x, z] = [0, 1].map(
        (i) => place(at[i]!) + (place(to[i]!) - place(at[i]!)) * part,
      ) as [number, number];
      piece.position.set(x, Math.sin(Math.PI * part) * 0.035, z);
      piece.rotation.set(0, facing, 0);
      // It stands on the rim of its foot, so it goes up a little as it leans.
      piece.rotateZ(rock.value * 0.5);
      piece.position.y += Math.abs(Math.sin(rock.value * 0.5)) * 0.019;
    },
    poke: move,
  };
};
