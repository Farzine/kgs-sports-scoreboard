import {
  CanvasTexture,
  CylinderGeometry,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import { GRAVITY, moveBall, type Ball } from "@/lib/physics";
import { paint, picture, solid } from "./parts";
import type { Build } from "./stage";

/** Size 5: 22 cm across. */
const RADIUS = 0.11;

/** The middles of the four panels: the corners of a tetrahedron. */
const PANELS = (
  [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ] as const
).map(([x, y, z]) => {
  const middle = new Vector3(x, y, z).normalize();
  const right = new Vector3(0, 1, 0).cross(middle).normalize();
  return { middle, right, up: middle.clone().cross(right) };
});
/** Blue, green and red for the three hosts of 2026, and gold for the cup. */
const WAVES = [
  [38, 72, 222],
  [22, 158, 72],
  [226, 28, 40],
] as const;
const GOLD = [212, 170, 78] as const;
const WHITE = [248, 249, 250] as const;

/**
 * The skin of the ball: four panels with curved seams, and three waves of
 * colour that turn around the middle of each one. Worked out for every spot of
 * the sphere, so that nothing is squeezed at the poles.
 */
function skin(wide = 1280) {
  const high = wide / 2;
  const [colour, relief] = [0, 1].map(() => {
    const canvas = new OffscreenCanvas(wide, high);
    const context = canvas.getContext("2d")!;
    return { canvas, context, data: context.createImageData(wide, high) };
  }) as [Sheet, Sheet];
  const spot = new Vector3();
  for (let row = 0; row < high; row++)
    for (let column = 0; column < wide; column++) {
      const around = (column / wide) * 2 * Math.PI;
      const down = ((row + 0.5) / high) * Math.PI;
      spot.set(
        -Math.cos(around) * Math.sin(down),
        Math.cos(down),
        Math.sin(around) * Math.sin(down),
      );
      let [best, second, turn, far] = [-9, -9, 0, 0];
      for (const { middle, right, up } of PANELS) {
        const near = spot.dot(middle);
        const angle = Math.atan2(spot.dot(up), spot.dot(right));
        // The seams swing out and in three times around a panel.
        const reach = near + 0.1 * Math.sin(3 * angle + 0.6);
        if (reach > best) {
          second = best;
          best = reach;
          turn = angle;
          far = Math.acos(Math.min(1, near));
        } else if (reach > second) second = reach;
      }
      const seam = best - second;
      const arm = ((((turn + far * 1.25) * 3) / (2 * Math.PI) + 3) %
        3) as number;
      const across = Math.abs((arm % 1) - 0.5);
      const width = 0.07 + 0.3 * Math.min(1, far / 1.05) ** 1.3;
      const inside = far > 0.2 ? width - across : -1;
      const ink: readonly [number, number, number] =
        inside > 0.035
          ? WAVES[Math.floor(arm) % 3]!
          : inside > 0
            ? GOLD
            : WHITE;
      const dark = seam < 0.016 ? 0.42 : 1;
      const at = (row * wide + column) * 4;
      for (let i = 0; i < 3; i++) colour.data.data[at + i] = ink[i]! * dark;
      colour.data.data[at + 3] = 255;
      // Sunk seams, fine grooves and grained leather.
      const groove =
        Math.abs(Math.sin(far * 26)) < 0.1 && inside > 0.05 ? 34 : 0;
      relief.data.data[at] =
        Math.min(1, seam / 0.05) ** 0.5 * 205 - groove + Math.random() * 22;
      relief.data.data[at + 3] = 255;
    }
  return [colour, relief].map(({ canvas, context, data }, i) => {
    context.putImageData(data, 0, 0);
    const texture = new CanvasTexture(canvas);
    texture.wrapS = RepeatWrapping;
    texture.anisotropy = 8;
    if (!i) texture.colorSpace = SRGBColorSpace;
    return texture;
  }) as [CanvasTexture<OffscreenCanvas>, CanvasTexture<OffscreenCanvas>];
}
interface Sheet {
  canvas: OffscreenCanvas;
  context: OffscreenCanvasRenderingContext2D;
  data: ImageData;
}

/** A ball of the 2026 kind: white, with waves in blue, green and red. */
export function football() {
  const [map, bumpMap] = skin();
  return solid(
    new SphereGeometry(RADIUS, 96, 64),
    paint("#ffffff", 0.36, {
      map,
      bumpMap,
      bumpScale: 1.6,
      clearcoat: 0.55,
      clearcoatRoughness: 0.3,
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
    rim: "#9db8ff",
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
