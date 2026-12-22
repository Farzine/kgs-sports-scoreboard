import type { Sport } from "@/sports";
import { cn } from "@/lib/utils";

type Point = readonly [number, number];
/** Tint: 0 is the darkest cut of the sport's colour, 5 the lightest. */
type Facet = readonly [tint: number, ...points: Point[]];

const TINTS = [
  "color-mix(in oklab, var(--sport) 22%, var(--background))",
  "color-mix(in oklab, var(--sport) 40%, var(--background))",
  "color-mix(in oklab, var(--sport) 60%, var(--background))",
  "color-mix(in oklab, var(--sport) 82%, var(--background))",
  "var(--sport)",
  "color-mix(in oklab, var(--sport) 55%, white)",
];

const round = (value: number) => Math.round(value * 100) / 100;
const polar = (radius: number, degrees: number, cx = 48, cy = 48): Point => {
  const angle = ((degrees - 90) * Math.PI) / 180;
  return [
    round(cx + radius * Math.cos(angle)),
    round(cy + radius * Math.sin(angle)),
  ];
};
const steps = (count: number) => Array.from({ length: count }, (_, i) => i);

/** A football cut like a gem: dark pentagons between light facets. */
const football: Facet[] = [
  ...steps(5).flatMap((i): Facet[] => {
    const at = i * 72;
    const [inner, next] = [polar(17, at), polar(17, at + 72)];
    const [low, high] = [polar(37, at + 20), polar(37, at + 52)];
    const middle = polar(27, at + 36);
    const light = [5, 3, 2, 3, 4][i]!;
    return [
      [light, inner, polar(30, at), low, middle],
      [light - 1, inner, middle, next],
      [light, middle, low, high],
      [Math.max(light - 2, 1), next, middle, high, polar(30, at + 72)],
      [
        Math.max(light - 1, 1),
        low,
        high,
        polar(44, at + 52),
        polar(44, at + 36),
        polar(44, at + 20),
      ],
      [
        0,
        polar(30, at),
        low,
        polar(44, at + 20),
        polar(44, at),
        polar(44, at - 20),
        polar(37, at - 20),
      ],
    ];
  }),
  [0, ...steps(5).map((i) => polar(17, i * 72))],
];

const knight: Facet[] = [
  [5, [44, 8], [52, 16], [42, 24]],
  [4, [52, 16], [64, 24], [50, 34], [42, 24]],
  [3, [64, 24], [72, 40], [54, 44], [50, 34]],
  [2, [72, 40], [75, 60], [56, 60], [54, 44]],
  [1, [75, 60], [74, 74], [54, 74], [56, 60]],
  [4, [42, 24], [50, 34], [34, 40], [30, 32]],
  [3, [30, 32], [34, 40], [20, 54], [18, 46]],
  [5, [20, 54], [34, 40], [36, 50], [27, 58]],
  [2, [34, 40], [50, 34], [54, 44], [44, 54], [36, 50]],
  [1, [44, 54], [54, 44], [56, 60], [42, 66]],
  [3, [42, 66], [56, 60], [54, 74], [32, 74]],
  [4, [24, 78], [78, 78], [74, 74], [30, 74]],
  [2, [24, 78], [78, 78], [82, 88], [20, 88]],
];

const wheel = (cx: number): Facet[] => [
  [0, ...steps(8).map((i) => polar(11, i * 45 + 22.5, cx, 66))],
  [3, ...steps(8).map((i) => polar(6, i * 45 + 22.5, cx, 66))],
  [5, polar(6, 292.5, cx, 66), polar(6, 337.5, cx, 66), [cx, 66]],
];
const car: Facet[] = [
  [5, [34, 38], [56, 36], [52, 44], [28, 48]],
  [3, [56, 36], [70, 46], [52, 44]],
  [1, [38, 41], [51, 40], [48, 46], [31, 48]],
  [1, [55, 40], [65, 46], [52, 45]],
  [4, [6, 54], [28, 48], [52, 44], [48, 56], [8, 60]],
  [3, [52, 44], [70, 46], [90, 50], [66, 56], [48, 56]],
  [2, [8, 60], [48, 56], [66, 56], [64, 68], [10, 68]],
  [1, [66, 56], [90, 50], [92, 62], [88, 68], [64, 68]],
  [5, [6, 54], [16, 51], [14, 57], [8, 60]],
  [4, [82, 40], [92, 38], [92, 42], [86, 44], [88, 50], [82, 48]],
  ...wheel(25),
  ...wheel(75),
];

const board: Facet[] = [
  ...steps(20).flatMap((i): Facet[] => {
    const [from, to] = [i * 18 - 9, i * 18 + 9];
    const light = i % 2 === 0;
    return [
      [
        light ? 4 : 0,
        polar(44, from),
        polar(44, to),
        polar(38, to),
        polar(38, from),
      ],
      [
        light ? 0 : 3,
        polar(38, from),
        polar(38, to),
        polar(9, to),
        polar(9, from),
      ],
    ];
  }),
  [0, ...steps(10).map((i) => polar(9, i * 36))],
  [5, ...steps(5).map((i) => polar(4.5, i * 72))],
  // The dart, flying in from the top right.
  [5, [48, 48], [66, 27], [69, 30]],
  [4, [66, 27], [76, 8], [80, 19], [69, 30]],
  [5, [69, 30], [80, 19], [90, 22]],
];

const blade = steps(10).map((i) => polar(31, i * 36 - 27, 41, 38));
const paddle: Facet[] = [
  ...steps(10).map((i): Facet => [
    [5, 4, 3, 2, 1, 1, 2, 3, 4, 5][i]!,
    blade[i]!,
    blade[(i + 1) % 10]!,
    [37, 34],
  ]),
  [1, [56, 60], [64, 52], [72, 62], [66, 68]],
  [5, [66, 68], [72, 62], [88, 80], [82, 86]],
  [3, [66, 68], [82, 86], [79, 89], [62, 71]],
  [5, polar(8, 0, 82, 26), polar(8, 72, 82, 26), [82, 26]],
  [5, polar(8, 288, 82, 26), polar(8, 0, 82, 26), [82, 26]],
  [4, polar(8, 72, 82, 26), polar(8, 144, 82, 26), [82, 26]],
  [3, polar(8, 144, 82, 26), polar(8, 216, 82, 26), [82, 26]],
  [4, polar(8, 216, 82, 26), polar(8, 288, 82, 26), [82, 26]],
];

const EMBLEMS: Record<Sport, Facet[]> = {
  fifa: football,
  chess: knight,
  nfs: car,
  darts: board,
  "table-tennis": paddle,
};

/** The sport's emblem, cut from flat facets like the company's glass kite. */
export function Emblem({
  sport,
  className,
}: {
  sport: Sport;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 96 96"
      data-sport={sport}
      aria-hidden
      className={cn("size-12 shrink-0", className)}
      strokeLinejoin="round"
      strokeWidth={0.4}
    >
      {EMBLEMS[sport].map(([tint, ...points], index) => (
        <polygon
          key={index}
          points={points.map((point) => point.join(",")).join(" ")}
          fill={TINTS[tint]}
          // Closes the hairline between neighbouring facets.
          stroke={TINTS[tint]}
        />
      ))}
    </svg>
  );
}

/** The two diamonds of the company mark. */
export function KiteMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 19"
      aria-hidden
      className={cn("h-[1em] shrink-0", className)}
      fill="currentColor"
    >
      <path d="M8.07989 0L0.159668 8.15297L4.98029 14.4766L8.07989 11.2855L11.18 14.4766L16.0001 8.15297L8.07989 0Z" />
      <path d="M8.07831 18.541L10.3275 15.5908L8.07831 13.2759L5.82959 15.5908L8.07831 18.541Z" />
    </svg>
  );
}
