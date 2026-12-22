/**
 * The skin of the 2026 World Cup ball, drawn from measures of the real one.
 *
 * Four panels meet in six S-shaped seams, one around each half axis. Every seam
 * holds two lobes of one colour, opposite seams share it: red on x, green on y,
 * blue on z. Around the middle of each panel three bands turn like a wave, one
 * in each colour. So one lobe, one band and one seam make the whole ball.
 *
 * All points are angles in radians on a flat chart: the lobes and the seam
 * around the middle of a seam, the band around the middle of a panel.
 */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

type Spot = readonly [x: number, y: number];
type Context = OffscreenCanvasRenderingContext2D;

const LOBE: Spot[] = [
  [-0.378, 0.824],
  [-0.378, 0.824],
  [-0.242, 0.772],
  [-0.091, 0.734],
  [0.06, 0.719],
  [0.212, 0.696],
  [0.363, 0.666],
  [0.484, 0.628],
  [0.56, 0.567],
  [0.605, 0.484],
  [0.62, 0.363],
  [0.626, 0.18],
  [0.623, 0],
  [0.605, -0.09],
  [0.552, -0.18],
  [0.469, -0.25],
  [0.363, -0.277],
  [0.257, -0.25],
  [0.166, -0.18],
  [0.126, -0.09],
  [0.11, 0.03],
  [0.106, 0.166],
  [0.098, 0.287],
  [0.082, 0.365],
  [0.06, 0.415],
  [0.032, 0.49],
  [-0.013, 0.568],
  [-0.088, 0.652],
  [-0.18, 0.728],
  [-0.27, 0.786],
];
const BAND: Spot[] = [
  [-0.463, -0.654],
  [-0.463, -0.654],
  [-0.363, -0.594],
  [-0.285, -0.552],
  [-0.21, -0.485],
  [-0.135, -0.39],
  [-0.062, -0.282],
  [0.03, -0.168],
  [0.122, -0.078],
  [0.2, -0.02],
  [0.275, 0.022],
  [0.35, 0.052],
  [0.42, 0.068],
  [0.5, 0.068],
  [0.6, 0.044],
  [0.686, -0.003],
  [0.753, -0.051],
  [0.797, -0.102],
  [0.797, -0.102],
  [0.765, -0.081],
  [0.693, -0.043],
  [0.612, -0.018],
  [0.531, -0.01],
  [0.441, -0.02],
  [0.357, -0.045],
  [0.277, -0.08],
  [0.202, -0.128],
  [0.135, -0.193],
  [0.065, -0.281],
  [-0.01, -0.378],
  [-0.08, -0.452],
  [-0.17, -0.528],
  [-0.265, -0.585],
  [-0.355, -0.625],
];
/** From the middle of the seam to the corner where three panels meet. */
const SEAM: Spot[] = [
  [0, 0],
  [-0.012, -0.075],
  [-0.004, -0.17],
  [0.045, -0.285],
  [0.151, -0.393],
  [0.287, -0.444],
  [0.424, -0.424],
  [0.56, -0.348],
  [0.673, -0.212],
  [0.73, -0.06],
  [0.744, 0.09],
  [0.734, 0.303],
  [0.703, 0.514],
  [0.664, 0.664],
];
/** Shallow waves pressed into the white around the head of a lobe. */
const WAVES: Spot[][] = [
  [
    [0.07, -0.13],
    [0.045, -0.2],
    [0.1, -0.3],
    [0.2, -0.372],
  ],
  [
    [0.22, -0.3],
    [0.33, -0.34],
    [0.44, -0.33],
    [0.55, -0.265],
  ],
  [
    [0.61, -0.19],
    [0.665, -0.08],
    [0.68, 0.08],
    [0.67, 0.3],
  ],
];

/** The jagged edge of the maple leaf. The leaf is on the lower left. */
const LEAF: Spot[] = [
  [0.02, 0.32],
  [0.106, 0.484],
  [0.34, 0.204],
  [0.585, 0.461],
  [0.7, 0.42],
  [0.62, 0.363],
  [0.393, 0.185],
  [0.4, 0.15],
  [0.185, 0.053],
  [0.21, 0.028],
  [0.439, 0.015],
  [0.375, -0.1],
  [0.52, -0.24],
  [0.3, -0.5],
  [-0.1, -0.2],
];

function star(x: number, y: number, size: number, turn: number, waist = 0.42) {
  return Array.from({ length: 10 }, (_, i): Spot => {
    const angle = turn + (i * Math.PI) / 5;
    const far = i % 2 ? size * waist : size;
    return [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
  });
}

/** A feather from one point to another, as a curved leaf with two tips. */
function feather(
  [ax, ay]: Spot,
  [bx, by]: Spot,
  bend: number,
  wide: number,
): Spot[] {
  const [dx, dy] = [bx - ax, by - ay];
  const side = (way: number) =>
    [0, 0, 0.12, 0.35, 0.6, 0.82, 1].map((t): Spot => {
      // Fullest behind the tip, like the feathers of a wing.
      const off =
        bend * Math.sin(t * Math.PI) +
        way * wide * Math.sin(t ** 0.75 * Math.PI);
      return [ax + dx * t - dy * off, ay + dy * t + dx * off];
    });
  return [...side(1), ...side(-1).reverse()];
}
/** The eagle: crown, eye and beak above, the wing below. */
const FEATHERS = [
  feather([0.17, 0.4], [0.02, 0.7], -0.18, 0.2),
  feather([0.2, 0.44], [0.24, 0.69], 0.12, 0.17),
  feather([0.27, 0.5], [0.44, 0.63], 0.2, 0.17),
  feather([0.29, 0.44], [0.59, 0.5], 0.18, 0.12),
  feather([0.09, 0.27], [0.5, 0.41], -0.16, 0.075),
  feather([0.1, 0.13], [0.62, 0.38], -0.2, 0.07),
  feather([0.11, 0], [0.62, 0.25], -0.24, 0.075),
  feather([0.13, -0.12], [0.62, 0.11], -0.26, 0.08),
  feather([0.22, -0.23], [0.61, -0.02], -0.22, 0.085),
];

const GOLD = "#c2a45c";

function trace(points: readonly Spot[], close = true, smooth = true) {
  const path = new Path2D();
  const count = points.length;
  if (!smooth) {
    for (const [x, y] of points) path.lineTo(x, y);
    if (close) path.closePath();
    return path;
  }
  const at = (i: number) => points[(i + count) % count]!;
  const between = (i: number): Spot => [
    (at(i)[0] + at(i + 1)[0]) / 2,
    (at(i)[1] + at(i + 1)[1]) / 2,
  ];
  path.moveTo(...(close ? between(-1) : at(0)));
  for (let i = close ? 0 : 1; i < count - (close ? 0 : 1); i++)
    path.quadraticCurveTo(...at(i), ...between(i));
  if (!close) path.lineTo(...at(count - 1));
  return path;
}

/** Lines that follow an edge, further and further away from it. */
function echo(
  c: Context,
  path: Path2D,
  count: number,
  gap: number,
  colours: readonly [string, string],
) {
  c.lineJoin = "miter";
  c.miterLimit = 12;
  for (let i = count; i > 0; i--) {
    c.lineWidth = i * gap * 2;
    c.strokeStyle = colours[i % 2]!;
    c.stroke(path);
  }
}

/** Worn print: fine grains of a lighter colour. */
function grain(c: Context, path: Path2D, colour: string, count: number) {
  c.save();
  c.clip(path);
  c.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    const size = 0.002 + Math.random() * 0.005;
    c.fillRect(
      Math.random() * 0.8 - 0.1,
      Math.random() * 1.1 - 0.3,
      size,
      size * 0.7,
    );
  }
  c.restore();
}

const PRINTS: ((c: Context) => void)[] = [
  // Canada: a maple leaf.
  (c) => {
    const leaf = trace(LEAF, true, false);
    c.fillStyle = "#c90f0c";
    c.fillRect(-1, -1, 2, 2);
    c.save();
    const dark = new Path2D();
    dark.ellipse(0.02, 0.36, 0.47, 0.5, 0, 0, 7);
    dark.ellipse(0.4, 0.02, 0.13, 0.2, 0, 0, 7);
    c.clip(dark);
    echo(c, leaf, 26, 0.0115, ["#3d0606", "#c5140d"]);
    c.restore();
    c.fillStyle = "#cf2410";
    c.fill(leaf);
    grain(c, leaf, "#ff8a5c66", 2600);
    grain(c, leaf, "#8f160f60", 1600);
    echo(c, leaf, 1, 0.009, ["", "#360505"]);
    c.lineWidth = 0.005;
    c.strokeStyle = GOLD;
    c.stroke(leaf);
  },
  // Mexico: the feathers of an eagle.
  (c) => {
    const paths = FEATHERS.map((points) => trace(points));
    c.fillStyle = "#0a5a22";
    c.fillRect(-1, -1, 2, 2);
    const whole = new Path2D();
    for (const path of paths) whole.addPath(path);
    echo(c, whole, 24, 0.0105, ["#04300f", "#0f8a2c"]);
    for (const path of paths) {
      echo(c, path, 1, 0.014, ["", "#032a0d"]);
      c.fillStyle = "#17a033";
      c.fill(path);
      grain(c, path, "#8ee86f90", 700);
      grain(c, path, "#04551a80", 700);
      c.lineWidth = 0.005;
      c.strokeStyle = GOLD;
      c.stroke(path);
    }
  },
  // The United States: stars.
  (c) => {
    const big = trace(star(0.363, 0.365, 0.385, 1.4, 0.44), true, false);
    c.fillStyle = "#0a1f8a";
    c.fillRect(-1, -1, 2, 2);
    c.save();
    c.beginPath();
    c.rect(0.4, -0.4, 0.4, 1.2);
    c.clip();
    echo(c, big, 26, 0.0115, ["#0b2c9a", "#0f6ad6"]);
    c.restore();
    c.save();
    c.beginPath();
    c.rect(-0.5, -0.4, 0.9, 1.3);
    c.clip();
    echo(c, big, 7, 0.0105, ["#0a1f8a", "#93a6ea"]);
    c.restore();
    for (const [x, y, size, turn] of [
      [0, 0, 0, 0],
      [0.219, -0.023, 0.105, 1.42],
      [0.408, -0.158, 0.058, 1.75],
      [0.126, 0.628, 0.06, 1.45],
    ] as const) {
      const path = size ? trace(star(x, y, size, turn), true, false) : big;
      c.fillStyle = "#1c80dc";
      c.fill(path);
      grain(c, path, "#d9e6c890", 2600);
      grain(c, path, "#0a479c90", 1400);
      c.lineWidth = 0.0065;
      c.strokeStyle = GOLD;
      c.stroke(path);
    }
  },
];
const BANDS = [
  ["#c8150f", "#ff9d86"],
  ["#0a5222", "#86c993"],
  ["#132c9c", "#94a5ee"],
] as const;

/** Half as wide as a chart, in radians. */
const REACH = 1;
interface Chart {
  data: Uint8ClampedArray;
  size: number;
}

function chart(size: number, draw: (c: Context) => void): Chart {
  const c = new OffscreenCanvas(size, size).getContext("2d", {
    willReadFrequently: true,
  })!;
  const scale = size / 2 / REACH;
  c.setTransform(scale, 0, 0, -scale, size / 2, size / 2);
  draw(c);
  return { data: c.getImageData(0, 0, size, size).data, size };
}

/** Adds the colour of a chart at the angles `x`, `y` on top of `out`. */
function mix({ data, size }: Chart, x: number, y: number, out: number[]) {
  const u = ((x / REACH + 1) / 2) * size - 0.5;
  const v = ((1 - y / REACH) / 2) * size - 0.5;
  if (u < 0 || v < 0 || u >= size - 1 || v >= size - 1) return;
  const [left, top] = [u | 0, v | 0];
  const [fu, fv] = [u - left, v - top];
  let [r, g, b, a] = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const at = ((top + (i >> 1)) * size + left + (i & 1)) * 4;
    const share =
      (i & 1 ? fu : 1 - fu) * (i >> 1 ? fv : 1 - fv) * (data[at + 3]! / 255);
    r += data[at]! * share;
    g += data[at + 1]! * share;
    b += data[at + 2]! * share;
    a += share;
  }
  out[0] = out[0]! * (1 - a) + r;
  out[1] = out[1]! * (1 - a) + g;
  out[2] = out[2]! * (1 - a) + b;
}

/** Colours and relief of the ball, for a sphere of three.js. */
export function footballSkin(wide = 2048) {
  const high = wide / 2;
  /** Both halves of a seam are the same, half a turn apart. */
  const twice = (c: Context, draw: () => void) => {
    draw();
    c.rotate(Math.PI);
    draw();
  };
  const lobe = trace(LOBE);
  const lobes = PRINTS.map((print) =>
    chart(1200, (c) =>
      twice(c, () => {
        c.save();
        c.clip(lobe);
        print(c);
        c.restore();
        c.lineWidth = 0.007;
        c.strokeStyle = GOLD;
        c.stroke(lobe);
      }),
    ),
  );
  const bands = chart(1200, (c) => {
    const band = trace(BAND);
    // The measured band is the green one.
    for (const colour of [1, 2, 0]) {
      const [fill, line] = BANDS[colour]!;
      c.save();
      c.clip(band);
      c.fillStyle = fill;
      c.fillRect(-1, -1, 2, 2);
      c.strokeStyle = line;
      c.lineWidth = 0.0032;
      c.globalAlpha = 0.75;
      // Fine lines that bend once, as if folded.
      for (let i = -44; i < 44; i++) {
        const at = i * 0.0165;
        c.stroke(
          trace(
            [
              [-0.75, at - 0.95],
              [0.02, at - 0.1],
              [0.9, at + 0.02],
            ],
            false,
            false,
          ),
        );
      }
      c.restore();
      c.rotate((-2 * Math.PI) / 3);
    }
  });
  const relief = chart(900, (c) => {
    c.fillStyle = "#c8c8c8";
    c.fillRect(-1, -1, 2, 2);
    c.lineCap = "round";
    const press = (path: Path2D, wide: number, deep: number) => {
      for (let i = 1; i <= 6; i++) {
        c.lineWidth = (wide * (7 - i)) / 6;
        c.strokeStyle = `rgba(0,0,0,${deep / 6})`;
        c.stroke(path);
      }
    };
    twice(c, () => {
      press(trace(SEAM, false), 0.055, 1.6);
      for (const wave of WAVES) press(trace(wave, false), 0.034, 0.6);
      press(lobe, 0.02, 0.5);
    });
  });

  const [colour, bump] = [0, 1].map(() => {
    const canvas = new OffscreenCanvas(wide, high);
    const context = canvas.getContext("2d")!;
    return { canvas, context, image: context.createImageData(wide, high) };
  }) as [Sheet, Sheet];
  const middle = 1 / Math.sqrt(3);
  const ink = [0, 0, 0];
  const depth = [0, 0, 0];
  // Half turns around the axes change nothing, so a quarter is enough.
  for (let row = 0; row < high / 2; row++) {
    const down = ((row + 0.5) / high) * Math.PI;
    const [flat, up] = [Math.sin(down), Math.cos(down)];
    for (let column = 0; column < high; column++) {
      const around = ((column + 0.5) / wide) * 2 * Math.PI;
      const spot = [-Math.cos(around) * flat, up, Math.sin(around) * flat];
      ink[0] = ink[1] = 246;
      ink[2] = 243;
      depth[0] = 200;
      let nearest = 0;
      for (let axis = 0; axis < 3; axis++) {
        // The other half of an axis is half a turn away.
        const side = spot[axis]! < 0 ? -1 : 1;
        const near = spot[axis]! * side;
        if (near < 0.545) continue;
        const [x, y] = [spot[(axis + 1) % 3]! * side, spot[(axis + 2) % 3]!];
        const far = Math.acos(near) / (Math.hypot(x, y) || 1);
        mix(lobes[axis]!, x * far, y * far, ink);
        if (near > nearest) {
          nearest = near;
          mix(relief, x * far, y * far, depth);
        }
      }
      // The nearest middle of a panel: turned until it lies at (1, -1, 1).
      const [x, y, z] = spot as [number, number, number];
      let [best, px, py, pz] = [-9, x, y, z];
      for (const [a, b, c] of HALF_TURNS) {
        const near = x * a - y * b + z * c;
        if (near > best) [best, px, py, pz] = [near, x * a, y * b, z * c];
      }
      const right = (px + py) * Math.SQRT1_2;
      const above = (py - px + 2 * pz) / Math.sqrt(6);
      const far =
        Math.acos(Math.min(1, best * middle)) / (Math.hypot(right, above) || 1);
      mix(bands, right * far, above * far, ink);
      // A thin shadow lies in the seams.
      const shade = 1 - Math.max(0, 110 - depth[0]!) / 300;
      const rough = depth[0]! + Math.random() * 7;
      const below = high - 1 - row;
      for (const at of [
        row * wide + column,
        row * wide + column + high,
        below * wide + wide - 1 - column,
        below * wide + high - 1 - column,
      ]) {
        for (let i = 0; i < 3; i++)
          colour.image.data[at * 4 + i] = ink[i]! * shade;
        bump.image.data[at * 4] = rough;
        colour.image.data[at * 4 + 3] = bump.image.data[at * 4 + 3] = 255;
      }
    }
  }
  return [colour, bump].map(({ canvas, context, image }, i) => {
    context.putImageData(image, 0, 0);
    const texture = new CanvasTexture(canvas);
    texture.wrapS = RepeatWrapping;
    texture.anisotropy = 8;
    if (!i) texture.colorSpace = SRGBColorSpace;
    return texture;
  }) as [CanvasTexture<OffscreenCanvas>, CanvasTexture<OffscreenCanvas>];
}
interface Sheet {
  canvas: OffscreenCanvas;
  context: Context;
  image: ImageData;
}
const HALF_TURNS = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
] as const;
