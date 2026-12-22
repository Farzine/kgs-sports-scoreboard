import {
  ACESFilmicToneMapping,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  Line,
  Mesh,
  MeshPhysicalMaterial,
  OctahedronGeometry,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type KiteTone = "glass" | "gold";

/** One bow on the tail for each sport, in the sport's colour. */
const BOWS = ["#6fe36b", "#efe0bd", "#ffa826", "#b99eff", "#5bcfff"];

// The outline of the company mark, moved so that its middle is at 0,0.
const UPPER = [
  [0, 8.15],
  [-7.92, 0],
  [-3.1, -6.33],
  [0, -3.14],
  [3.1, -6.33],
  [7.92, 0],
] as const;
const LOWER = [
  [0, -5.1],
  [-2.25, -7.44],
  [0, -10.4],
  [2.25, -7.44],
] as const;

/**
 * Cuts a flat outline into facets that meet in a ridge, front and back. Every
 * facet runs from dark at the rim to light at the ridge, as thick glass does.
 */
function cut(
  outline: readonly (readonly [number, number])[],
  ridge: number[],
  depth: number,
) {
  const points: number[] = [];
  const shades: number[] = [];
  const rim = 0.5;
  const [x, y] = ridge as [number, number];
  outline.forEach(([ax, ay], index) => {
    const [bx, by] = outline[(index + 1) % outline.length]!;
    points.push(ax, ay, 0, bx, by, 0, x, y, depth);
    points.push(bx, by, 0, ax, ay, 0, x, y, -depth);
    for (const shade of [rim, 0.85, 1.25, 0.85, rim, 1.25])
      shades.push(shade, shade, shade);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(shades, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Draws the turning kite on `canvas`. Returns a function that removes it. */
export function mountKite(canvas: HTMLCanvasElement, tone: KiteTone) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const scene = new Scene();
  const room = new PMREMGenerator(renderer);
  const environment = room.fromScene(new RoomEnvironment(), 0.03);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.3;
  const camera = new PerspectiveCamera(30, 1, 1, 200);
  camera.position.set(0, -2.2, 57);

  const key = new DirectionalLight("#f2ffbf", 3.4);
  key.position.set(-20, 20, 9);
  const edge = new DirectionalLight(
    tone === "gold" ? "#fff2c4" : "#5cff9d",
    1.1,
  );
  edge.position.set(18, -14, 5);
  scene.add(key, edge);

  const glass = (color: string, cutGlass = true) =>
    new MeshPhysicalMaterial({
      color,
      flatShading: true,
      side: DoubleSide,
      metalness: tone === "gold" ? 0.7 : 0.3,
      roughness: 0.2,
      vertexColors: cutGlass,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    });

  const kite = new Group();
  const upper = new Mesh(
    cut(UPPER, [0, 0.9], 4),
    glass(tone === "gold" ? "#d99a1c" : "#a9cf14"),
  );
  const lower = new Mesh(
    cut(LOWER, [0, -7.5], 1.2),
    glass(tone === "gold" ? "#fff0c0" : "#f3f7ec"),
  );
  kite.add(upper, lower);

  const string = new Line(
    new BufferGeometry(),
    new LineBasicMaterial({
      color: new Color("#8fa783"),
      transparent: true,
      opacity: 0.7,
    }),
  );
  const bows = BOWS.map((color) => {
    const bow = new Mesh(new OctahedronGeometry(0.8), glass(color, false));
    bow.scale.set(1.15, 0.8, 0.8);
    return bow;
  });
  scene.add(kite, string, ...bows);
  kite.position.set(1.8, 3, 0);

  let pointer = { x: 0, y: 0 };
  const lean = { x: 0, y: 0 };
  const follow = (event: PointerEvent) => {
    pointer = {
      x: event.clientX / innerWidth - 0.5,
      y: event.clientY / innerHeight - 0.5,
    };
  };

  function draw(ms: number) {
    const t = ms / 1000;
    lean.x += (pointer.x - lean.x) * 0.04;
    lean.y += (pointer.y - lean.y) * 0.04;
    kite.rotation.set(
      Math.sin(t * 0.7) * 0.08 + lean.y * 0.5,
      Math.sin(t * 0.45) * 0.5 + lean.x * 0.9,
      Math.sin(t * 0.6) * 0.06 - 0.16,
    );
    kite.updateMatrixWorld();

    // The tail hangs from the tip and follows the kite with a delay.
    const start = new Vector3(0, -10.4, 0).applyMatrix4(kite.matrixWorld);
    const curve = new CatmullRomCurve3(
      [0, 1, 2, 3, 4].map(
        (i) =>
          new Vector3(
            start.x - i * 1.9 + Math.sin(t * 0.9 - i * 0.9) * 0.28 * i,
            start.y - i * 0.9 + Math.cos(i * 1.7 + t * 0.7) * 0.42 * i,
            start.z + Math.sin(t * 0.6 - i) * 0.4 * i,
          ),
      ),
    );
    string.geometry.setFromPoints(curve.getPoints(48));
    bows.forEach((bow, i) => {
      bow.position.copy(curve.getPoint(0.2 + i * 0.2));
      bow.rotation.set(t * 0.4 + i, t * 0.5 + i, 0);
    });
    renderer.render(scene, camera);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  });
  resize.observe(canvas);

  // Nothing is drawn while the kite is out of view.
  const seen = new IntersectionObserver(([entry]) =>
    renderer.setAnimationLoop(entry!.isIntersecting ? draw : null),
  );
  seen.observe(canvas);
  addEventListener("pointermove", follow, { passive: true });

  return () => {
    removeEventListener("pointermove", follow);
    seen.disconnect();
    resize.disconnect();
    renderer.setAnimationLoop(null);
    for (const mesh of [upper, lower, ...bows]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    string.geometry.dispose();
    string.material.dispose();
    environment.dispose();
    room.dispose();
    renderer.dispose();
  };
}
