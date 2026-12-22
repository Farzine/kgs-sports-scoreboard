import {
  ACESFilmicToneMapping,
  DirectionalLight,
  Line,
  Material,
  Mesh,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Texture,
  WebGLRenderer,
  type ColorRepresentation,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

type Point = [x: number, y: number, z: number];

/** Something to watch: its parts are in the scene, this moves them. */
export interface Show {
  /** Where the camera stands and how much of the scene has to be visible. */
  camera: { from: Point; at: Point; width: number; height: number };
  /** Colour of the light from behind. */
  rim: ColorRepresentation;
  /** Physics, always in steps of the same length. */
  step(dt: number): void;
  /** Puts the parts where the physics left them. */
  draw?(): void;
  /** Someone clicked it. */
  poke?(): void;
}
export type Build = (scene: Scene) => Show;

const STEP = 1 / 240;

/** Plays a show on `canvas`. Returns a function that removes it. */
export function mountStage(canvas: HTMLCanvasElement, build: Build) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const scene = new Scene();
  const room = new PMREMGenerator(renderer);
  const environment = room.fromScene(new RoomEnvironment(), 0.03);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.45;

  const show = build(scene);
  const { from, at, width, height } = show.camera;
  const [dx, dy, dz] = [from[0] - at[0], from[1] - at[1], from[2] - at[2]];
  const distance = Math.hypot(dx, dy, dz);
  const camera = new PerspectiveCamera(30, 1, distance / 50, distance * 6);

  const key = new DirectionalLight("#fff6e6", 2.6);
  key.position.set(
    at[0] - distance * 0.45,
    at[1] + distance * 0.8,
    at[2] + distance * 0.5,
  );
  key.target.position.set(...at);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 5;
  const reach = Math.max(width, height) * 0.9;
  Object.assign(key.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: distance * 0.05,
    far: distance * 3,
  });
  key.shadow.normalBias = reach / 400;
  const rim = new DirectionalLight(show.rim, 2.2);
  rim.position.set(
    at[0] + distance * 0.6,
    at[1] + distance * 0.35,
    at[2] - distance * 0.6,
  );
  rim.target.position.set(...at);
  scene.add(key, key.target, rim, rim.target);

  const pointer = { x: 0, y: 0 };
  const lean = { x: 0, y: 0 };
  const follow = (event: PointerEvent) => {
    pointer.x = event.clientX / innerWidth - 0.5;
    pointer.y = event.clientY / innerHeight - 0.5;
  };
  const poke = () => show.poke?.();

  let last = 0;
  let due = 0;
  function frame(ms: number) {
    // After a pause the show goes on, it does not catch up.
    due += Math.min((ms - last) / 1000, 0.05);
    last = ms;
    for (; due >= STEP; due -= STEP) show.step(STEP);
    show.draw?.();
    lean.x += (pointer.x - lean.x) * 0.05;
    lean.y += (pointer.y - lean.y) * 0.05;
    const turn = Math.atan2(dx, dz) + lean.x * 0.6;
    const flat = Math.hypot(dx, dz);
    camera.position.set(
      at[0] + Math.sin(turn) * flat,
      at[1] + dy + lean.y * distance * 0.2,
      at[2] + Math.cos(turn) * flat,
    );
    camera.lookAt(...at);
    renderer.render(scene, camera);
  }

  const resize = new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    const visible = Math.max(height, width / camera.aspect);
    camera.fov = (Math.atan(visible / 2 / distance) * 360) / Math.PI;
    camera.updateProjectionMatrix();
  });
  resize.observe(canvas);

  // Nothing is drawn while the canvas is out of view.
  const seen = new IntersectionObserver((entries) =>
    renderer.setAnimationLoop(entries.at(-1)!.isIntersecting ? frame : null),
  );
  seen.observe(canvas);
  addEventListener("pointermove", follow, { passive: true });
  canvas.addEventListener("click", poke);

  return () => {
    removeEventListener("pointermove", follow);
    canvas.removeEventListener("click", poke);
    seen.disconnect();
    resize.disconnect();
    renderer.setAnimationLoop(null);
    scene.traverse((part) => {
      if (!(part instanceof Mesh || part instanceof Line)) return;
      part.geometry.dispose();
      for (const material of [part.material].flat() as Material[]) {
        for (const value of Object.values(material))
          if (value instanceof Texture) value.dispose();
        material.dispose();
      }
    });
    key.shadow.dispose();
    environment.dispose();
    room.dispose();
    renderer.dispose();
  };
}
