import { CylinderGeometry, SphereGeometry, Vector3 } from "three";
import { GRAVITY, moveBall, type Ball } from "@/lib/physics";
import { footballSkin } from "./football-skin";
import { paint, picture, solid } from "./parts";
import type { Build } from "./stage";

/** Size 5: 22 cm across. */
const RADIUS = 0.11;
const GRASS = { radius: RADIUS, restitution: 0.72, friction: 0.55 };
/** Half as wide as the round piece of grass. */
export const PITCH = 0.36;

/** The ball of the 2026 World Cup, without the marks of its makers. */
export function football() {
  const [map, bumpMap] = footballSkin();
  return solid(
    new SphereGeometry(RADIUS, 96, 64),
    paint("#ffffff", 0.42, {
      map,
      bumpMap,
      bumpScale: 2.6,
      clearcoat: 0.4,
      clearcoatRoughness: 0.35,
    }),
  );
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
  const ground = solid(new CylinderGeometry(PITCH, PITCH, 0.024, 96), [
    side,
    paint("#ffffff", 0.95, { map: top }),
    side,
  ]);
  ground.position.y = -0.012;
  ground.castShadow = false;
  return ground;
}

/** Kicks it up, so that it comes to rest near the middle of the pitch. */
export function lob(ball: Ball, random: () => number) {
  ball.vy = Math.sqrt(2 * GRAVITY * (0.17 + random() * 0.1));
  // It bounces and rolls about 2.2 times as far as it flies in a second.
  ball.vx = ((random() - 0.5) * 0.3 - ball.x) / 2.2;
  ball.spin = ball.vx / RADIUS;
}

/** One step. True while it rolls, and grass slows a rolling ball. */
export function rollOn(ball: Ball, dt: number) {
  moveBall(ball, GRASS, dt);
  if (ball.y > RADIUS || ball.vy !== 0) return false;
  ball.vx *= 1 - 0.9 * dt;
  ball.spin *= 1 - 0.9 * dt;
  return true;
}

const [FORWARD, UP] = [new Vector3(0, 0, -1), new Vector3(0, 1, 0)];

/** A ball that is kicked up, bounces, rolls out and is kicked again. */
export const footballShow: Build = (scene) => {
  const mesh = football();
  mesh.rotation.set(0.35, 0.3, 0);
  scene.add(mesh, pitch());

  const ball: Ball = { x: 0, y: 0.38, vx: 0, vy: 0, spin: 0 };
  /** Turns around the upright axis. They do not move it. */
  let twist = 5;
  let still = 0;
  const kick = () => {
    still = 0;
    lob(ball, Math.random);
    twist = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 5);
  };
  return {
    camera: {
      from: [0, 0.36, 1.5],
      at: [0, 0.165, 0],
      width: 0.76,
      height: 0.56,
    },
    rim: "#9db8ff",
    step(dt) {
      if (rollOn(ball, dt)) {
        twist *= 1 - 0.7 * dt;
        if ((still += dt) > 1.6) kick();
      }
      mesh.position.set(ball.x, ball.y, 0);
      mesh.rotateOnWorldAxis(FORWARD, ball.spin * dt);
      mesh.rotateOnWorldAxis(UP, twist * dt);
    },
    poke: kick,
  };
};
