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
import { knight } from "@/components/brand/three/knight";
import { ballMesh, paddle } from "@/components/brand/three/table-tennis";
import type { Sport } from "@/sports";

const group = (...parts: Object3D[]) => new Group().add(...parts);

/** The object, and from where it is seen. */
const POSES: Record<Sport, () => [Object3D, [number, number, number]]> = {
  fifa() {
    const ball = football();
    ball.rotation.set(0.35, 0.3, 0.1);
    return [ball, [0, 0.2, 1]];
  },
  chess() {
    const piece = knight();
    piece.rotation.y = -0.45;
    return [piece, [0, 0.12, 1]];
  },
  nfs: () => [car().group, [0.8, 0.38, 1]],
  darts() {
    const arrow = dart();
    // Bigger than life, or nobody sees it at 24 pixels.
    arrow.scale.setScalar(2.1);
    arrow.lookAt(0.55, 0.42, 1);
    return [group(dartboard(), arrow), [0.12, 0.08, 1]];
  },
  "table-tennis"() {
    const bat = paddle();
    bat.rotation.set(0.05, 0.35, -0.75);
    const ball = ballMesh();
    ball.position.set(0.085, 0.085, 0.05);
    ball.scale.setScalar(1.15);
    return [group(bat, ball), [0, 0.1, 1]];
  },
};

export function still(sport: Sport, size: number) {
  const canvas = document.createElement("canvas");
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.setSize(size * 2, size * 2, false);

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

  const small = document.createElement("canvas");
  small.width = small.height = size;
  const context = small.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, size, size);
  return small.toDataURL("image/webp", 0.9);
}

Object.assign(window, { still });
