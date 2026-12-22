import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  SphereGeometry,
  Vector3,
} from "three";
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GRAVITY, moveBall, type Ball } from "@/lib/physics";
import { paint, picture, solid } from "./parts";
import type { Build } from "./stage";

/** Size 5: 22 cm across. */
const RADIUS = 0.11;

/** The corners of an icosahedron. A football is one with its corners cut. */
const CORNERS = [-1, 1].flatMap((a) =>
  [-1, 1].flatMap((b) => {
    const c = (b * (1 + Math.sqrt(5))) / 2;
    return [new Vector3(0, a, c), new Vector3(a, c, 0), new Vector3(c, 0, a)];
  }),
);
const near = (a: Vector3, b: Vector3) => a !== b && a.distanceTo(b) < 2.001;
const third = (from: Vector3, to: Vector3) => from.clone().lerp(to, 1 / 3);

/** One leather panel: rounded, with its rim sunk into the seam. */
function panel(corners: Vector3[]) {
  const middle = corners
    .reduce((sum, corner) => sum.add(corner), new Vector3())
    .normalize();
  const rim = corners.map((corner) => corner.clone().normalize());
  const points: number[] = [];
  const cuts = 9;
  rim.forEach((a, index) => {
    const b = rim[(index + 1) % rim.length]!;
    // `i` steps out from the middle, `j` steps along the side.
    const at = (i: number, j: number) => {
      const out = i / cuts;
      const along = i ? j / i : 0;
      const sunk = 1 + 0.012 * (1 - out ** 2) - 0.04 * out ** 16;
      return middle
        .clone()
        .lerp(a.clone().lerp(b, along), out * 0.991)
        .setLength(RADIUS * sunk)
        .toArray();
    };
    for (let i = 0; i < cuts; i++)
      for (let j = 0; j <= i; j++) {
        points.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1));
        if (j < i)
          points.push(...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1));
      }
  });
  const geometry = mergeVertices(
    new BufferGeometry().setAttribute(
      "position",
      new Float32BufferAttribute(points, 3),
    ),
    RADIUS / 5000,
  );
  geometry.computeVertexNormals();
  return geometry;
}

/** Goes round `corners` as seen from outside, so that panels face outwards. */
function around(corners: Vector3[]) {
  const axis = corners
    .reduce((sum, corner) => sum.add(corner), new Vector3())
    .normalize();
  const x = corners[0]!.clone().projectOnPlane(axis).normalize();
  const y = axis.clone().cross(x);
  const angle = (point: Vector3) => Math.atan2(point.dot(y), point.dot(x));
  return corners.toSorted((a, b) => angle(a) - angle(b));
}

/** Twelve pentagons and twenty hexagons, sewn like the real thing. */
export function football() {
  const dark = CORNERS.map((corner) =>
    panel(
      around(
        CORNERS.filter((other) => near(corner, other)).map((other) =>
          third(corner, other),
        ),
      ),
    ),
  );
  const light = CORNERS.flatMap((a, i) =>
    CORNERS.slice(i + 1).flatMap((b, j) =>
      CORNERS.slice(i + j + 2)
        .filter((c) => near(a, b) && near(b, c) && near(a, c))
        .map((c) =>
          panel(
            around(
              [a, b, c].flatMap((from) =>
                [a, b, c]
                  .filter((to) => to !== from)
                  .map((to) => third(from, to)),
              ),
            ),
          ),
        ),
    ),
  );
  const leather = { clearcoat: 0.5, clearcoatRoughness: 0.35 };
  const ball = new Group();
  ball.add(
    solid(mergeGeometries(light), paint("#f6f8f4", 0.42, leather)),
    solid(mergeGeometries(dark), paint("#0b2517", 0.38, leather)),
    solid(new SphereGeometry(RADIUS * 0.972, 48, 32), paint("#0a120d", 0.9)),
  );
  return ball;
}

function pitch() {
  const top = picture(1024, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? "#116331" : "#0c5528";
      c.fillRect(i * 128, 0, 128, 1024);
    }
    // Blades of grass, so that it does not look like felt.
    for (let i = 0; i < 26_000; i++) {
      c.fillStyle = i % 2 ? "#ffffff10" : "#00000018";
      c.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 5);
    }
    c.strokeStyle = c.fillStyle = "#f3fbf2";
    c.lineWidth = 16;
    c.beginPath();
    c.arc(512, 512, 330, 0, 7);
    c.moveTo(0, 512);
    c.lineTo(1024, 512);
    c.stroke();
    c.beginPath();
    c.arc(512, 512, 22, 0, 7);
    c.fill();
  });
  const side = paint("#10331d", 0.9);
  const ground = solid(new CylinderGeometry(0.46, 0.46, 0.03, 96), [
    side,
    paint("#ffffff", 0.95, { map: top }),
    side,
  ]);
  ground.position.y = -0.015;
  ground.castShadow = false;
  return ground;
}

/** A ball that is kicked up, bounces, rolls out and is kicked again. */
export const footballShow: Build = (scene) => {
  const mesh = football();
  mesh.rotation.set(0.35, 0.3, 0);
  scene.add(mesh, pitch());

  const grass = { radius: RADIUS, restitution: 0.72, friction: 0.55 };
  const ball: Ball = { x: 0, y: 0.5, vx: 0.12, vy: 0, spin: -4 };
  const axis = new Vector3(0.18, 0.1, -1).normalize();
  let still = 0;
  const kick = () => {
    still = 0;
    ball.vy = Math.sqrt(2 * GRAVITY * (0.3 + Math.random() * 0.12));
    // Back towards the middle, from wherever it stopped.
    ball.vx = -ball.x * 0.7 + (Math.random() - 0.5) * 0.15;
    ball.spin = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 7);
    axis.set(Math.random() * 0.5 - 0.25, Math.random() * 0.4, -1).normalize();
  };
  return {
    camera: {
      from: [0, 0.42, 1.5],
      at: [0, 0.17, 0],
      width: 1,
      height: 0.78,
    },
    rim: "#3fe07f",
    step(dt) {
      moveBall(ball, grass, dt);
      if (ball.y <= RADIUS && ball.vy === 0) {
        // Grass slows a rolling ball.
        ball.vx *= 1 - 0.9 * dt;
        ball.spin *= 1 - 0.9 * dt;
        if ((still += dt) > 1.6) kick();
      }
      mesh.position.set(ball.x, ball.y, 0);
      mesh.rotateOnWorldAxis(axis, ball.spin * dt);
    },
    poke: kick,
  };
};
