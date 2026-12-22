import {
  ACESFilmicToneMapping,
  DirectionalLight,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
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
  /** The pointer, from -0.5 to 0.5 across the window. */
  aim?(x: number, y: number): void;
  /** Someone clicked it. */
  poke?(): void;
}
export type Build = (scene: Scene) => Show;

const STEP = 1 / 240;

/** A frame that takes longer than this, in milliseconds, is a slow one. */
const SLOW = 40;

/** What the page tells the stage. */
export interface Stage {
  size(width: number, height: number, ratio: number): void;
  /** Off while the canvas is out of view: nothing is drawn then. */
  play(on: boolean): void;
  aim(x: number, y: number): void;
  poke(): void;
}

/**
 * Plays a show on `canvas` and calls `ready` when there is something to see.
 * It knows nothing about the page, because it runs in a worker.
 */
export function mountStage(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  build: Build,
  ready?: () => void,
): Stage {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  // Asking for errors would make the graphics card finish first.
  renderer.debug.checkShaderErrors = false;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;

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
  let last = 0;
  let due = 0;
  let slow = 0;
  let shown = false;
  function frame(ms: number) {
    // A weak computer gets fewer pixels instead of fewer frames.
    slow = Math.max(0, slow + (last && ms - last > SLOW ? 1 : -1));
    if (slow > 20 && renderer.getPixelRatio() > 0.6) {
      renderer.setPixelRatio(renderer.getPixelRatio() * 0.75);
      slow = 0;
    }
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
    if (!shown) ready?.();
    shown = true;
  }

  let on = false;
  let compiled = false;
  const run = () => renderer.setAnimationLoop(on && compiled ? frame : null);
  void renderer.compileAsync(scene, camera).then(() => {
    compiled = true;
    run();
  });

  return {
    size(wide, tall, ratio) {
      renderer.setPixelRatio(Math.min(ratio, 2));
      renderer.setSize(wide, tall, false);
      camera.aspect = wide / tall;
      const visible = Math.max(height, width / camera.aspect);
      camera.fov = (Math.atan(visible / 2 / distance) * 360) / Math.PI;
      camera.updateProjectionMatrix();
    },
    play(next) {
      on = next;
      run();
    },
    aim(x, y) {
      pointer.x = x;
      pointer.y = y;
      show.aim?.(x, y);
    },
    poke: () => show.poke?.(),
  };
}
