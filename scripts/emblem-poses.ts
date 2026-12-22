/** Runs in the browser that `render-emblems.ts` opens. */
import {
  ACESFilmicToneMapping,
  Box3,
  DirectionalLight,
  Group,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { car } from "@/components/brand/three/car";
import { dart, dartboard } from "@/components/brand/three/dartboard";
import { football } from "@/components/brand/three/football";
import { kiteShow } from "@/components/brand/three/kite";
import { knight } from "@/components/brand/three/knight";
import { mountStage } from "@/components/brand/three/stage";
import { ballMesh, paddle } from "@/components/brand/three/table-tennis";
import type { Sport } from "@/sports";

const group = (...parts: Object3D[]) => new Group().add(...parts);

/** The object, and from where it is seen. */
const POSES: Record<Sport, () => [Object3D, [number, number, number]]> = {
  fifa() {
    const ball = football();
    // A corner of three panels, so that all three colours show.
    ball.rotation.set(-0.28, 1.09, -0.49);
    return [ball, [0, 0, 1]];
  },
  chess() {
    const piece = knight();
    piece.rotation.y = -0.45;
    return [piece, [0, 0.12, 1]];
  },
  nfs() {
    const { group: model, glow } = car();
    // The light on the road needs a road.
    model.remove(glow);
    return [model, [0.8, 0.38, 1]];
  },
  darts() {
    const arrow = dart();
    // Bigger than life, or nobody sees it at 24 pixels.
    arrow.scale.setScalar(2.1);
    arrow.lookAt(0.55, 0.42, 1);
    return [group(dartboard(), arrow), [0.12, 0.08, 1]];
  },
  "table-tennis"() {
    // One bat shows its red side, the other its black one.
    const [red, black] = [paddle(), paddle()];
    red.rotation.set(0.05, 0.25, 0.62);
    red.position.set(0.03, 0, 0.02);
    black.rotation.set(0.05, Math.PI - 0.25, 0.62);
    black.position.set(-0.03, 0, -0.02);
    const ball = ballMesh();
    ball.position.set(0.004, 0.125, 0.05);
    ball.scale.setScalar(1.25);
    return [group(red, black, ball), [0, 0.1, 1]];
  },
};

export function still(sport: Sport, sizes: number[]) {
  const canvas = document.createElement("canvas");
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.setSize(1024, 1024, false);

  const [object, from] = POSES[sport]();
  const scene = new Scene().add(object);
  scene.environment = new PMREMGenerator(renderer).fromScene(
    new RoomEnvironment(),
    0.03,
  ).texture;
  scene.environmentIntensity = 0.55;

  // Fills the picture: the corners of its box decide how far to zoom in.
  const box = new Box3().setFromObject(object, true);
  const middle = box.getCenter(new Vector3());
  const distance = box.getSize(new Vector3()).length() * 3;
  const camera = new PerspectiveCamera(30, 1, distance / 20, distance * 4);
  camera.position
    .set(...from)
    .setLength(distance)
    .add(middle);
  camera.lookAt(middle);
  camera.updateMatrixWorld();
  const spot = new Vector3();
  const seen = new Box3();
  object.traverse((part) => {
    const points = (part as { geometry?: { getAttribute: CallableFunction } })
      .geometry;
    if (!points) return;
    const position = points.getAttribute("position");
    for (let i = 0; i < position.count; i++)
      seen.expandByPoint(
        spot
          .fromBufferAttribute(position, i)
          .applyMatrix4(part.matrixWorld)
          .project(camera),
      );
  });
  const view = seen.getSize(new Vector3());
  const centre = seen.getCenter(new Vector3());
  const zoom = 1.92 / Math.max(view.x, view.y);
  camera.setViewOffset(1, 1, centre.x / 2, -centre.y / 2, 1, 1);
  camera.zoom = zoom;
  // The offset is counted in the zoomed picture.
  camera.setViewOffset(
    1,
    1,
    (centre.x / 2) * zoom,
    (-centre.y / 2) * zoom,
    1,
    1,
  );

  const light = (
    color: string,
    power: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const lamp = new DirectionalLight(color, power);
    lamp.position.set(x, y, z).multiplyScalar(distance).add(middle);
    lamp.target.position.copy(middle);
    scene.add(lamp, lamp.target);
    return lamp;
  };
  const key = light("#fff6e6", 2.8, -0.45, 0.8, 0.7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = distance / 4000;
  const reach = distance / 4;
  Object.assign(key.shadow.camera, {
    left: -reach,
    right: reach,
    top: reach,
    bottom: -reach,
    near: distance * 0.1,
    far: distance * 3,
  });
  light("#ffffff", 1.6, 0.8, 0.3, -0.5);
  renderer.render(scene, camera);

  return sizes.map((size) => {
    const small = document.createElement("canvas");
    small.width = small.height = size;
    const context = small.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(canvas, 0, 0, size, size);
    return small.toDataURL("image/webp", 0.86);
  });
}

/** The kite as the page shows it until the moving one is ready. */
export async function kitePoster() {
  const canvas = document.createElement("canvas");
  // The shape of its frame in the show, so that both lie exactly on top.
  const stage = mountStage(canvas, (scene) => ({
    ...kiteShow(scene),
    step() {},
  }));
  stage.size(810, 900, 1);
  stage.play(true);
  await new Promise((resolve) => setTimeout(resolve, 600));
  // Asked for after the stage has asked, so it runs after the stage has drawn
  // and before the browser clears the canvas.
  const url = await new Promise<string>((resolve) =>
    requestAnimationFrame(() => {
      const small = document.createElement("canvas");
      [small.width, small.height] = [810, 900];
      small.getContext("2d")!.drawImage(canvas, 0, 0, 810, 900);
      resolve(small.toDataURL("image/webp", 0.84));
    }),
  );
  stage.play(false);
  return url;
}

Object.assign(window, { still, kitePoster });
