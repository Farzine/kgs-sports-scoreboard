import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Mesh,
  MeshPhysicalMaterial,
  SRGBColorSpace,
  Vector3,
  type ColorRepresentation,
  type Material,
  type MeshPhysicalMaterialParameters,
} from "three";

export const paint = (
  color: ColorRepresentation,
  roughness = 0.5,
  more: MeshPhysicalMaterialParameters = {},
) => new MeshPhysicalMaterial({ color, roughness, ...more });

/** A mesh that throws and catches shadows. */
export function solid(
  geometry: BufferGeometry,
  material: Material | Material[],
) {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A picture drawn with the 2D canvas, `size` pixels wide and high. */
export function picture(
  size: number,
  draw: (context: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Middle, half height and half width of one slice. */
export type Slice = [x: number, y: number, high: number, wide: number];

/**
 * A smooth skin over slices along a path in the x-y plane, closed at both
 * ends. `power` 2 makes the slices ellipses, more makes them boxier.
 */
export function loft(slices: Slice[], power = 2, along = 72, around = 48) {
  const middle = new CatmullRomCurve3(
    slices.map(([x, y]) => new Vector3(x, y, 0)),
    false,
    "centripetal",
  );
  const size = new CatmullRomCurve3(
    slices.map(([, , high, wide], i) => new Vector3(high, wide, i * 1e-3)),
  );
  const round = (value: number) =>
    Math.sign(value) * Math.abs(value) ** (2 / power);
  const points: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    const at = middle.getPoint(t);
    const way = middle.getTangent(t);
    const { x: high, y: wide } = size.getPoint(t);
    for (let j = 0; j < around; j++) {
      const angle = (j / around) * 2 * Math.PI;
      const up = round(Math.cos(angle)) * high;
      points.push(
        at.x - way.y * up,
        at.y + way.x * up,
        round(Math.sin(angle)) * wide,
      );
      if (i === along) continue;
      const [a, b] = [i * around + j, i * around + ((j + 1) % around)];
      index.push(a, b, a + around, b, b + around, a + around);
    }
  }
  for (const [end, t] of [
    [0, 0],
    [along * around, 1],
  ] as const) {
    points.push(...middle.getPoint(t).toArray());
    const tip = points.length / 3 - 1;
    for (let j = 0; j < around; j++) {
      const [a, b] = [end + j, end + ((j + 1) % around)];
      index.push(tip, ...(t ? [a, b] : [b, a]));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
