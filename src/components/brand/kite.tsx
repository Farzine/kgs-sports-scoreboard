import { LiveObject } from "./live-object";

const TINTS = [
  "#d3ee4a",
  "#a9cf14",
  "#7fa80c",
  "#567a08",
  "#7fa60e",
  "#bfe02a",
];
const OUTLINE = [
  [8.08, 0],
  [0.16, 8.15],
  [4.98, 14.48],
  [8.08, 11.29],
  [11.18, 14.48],
  [16, 8.15],
];
/** The bows of the tail, with the place and the turn of each one. */
const BOWS = [
  ["#3fe07f", 5.9, 20.1, 40],
  ["#ecd9b0", 4.4, 21.2, 52],
  ["#ff9a2e", 2.7, 21.8, 74],
  ["#b794ff", 0.9, 22, 88],
  ["#4cc4ff", -0.9, 22.4, 66],
] as const;

/** The same kite as a drawing. */
const FlatKite = () => (
  <svg viewBox="-3 -2 22 26" className="size-full">
    <g transform="rotate(9 8 9)">
      {OUTLINE.map((point, index) => (
        <polygon
          key={index}
          points={`${point} ${OUTLINE[(index + 1) % 6]} 8.08,7.2`}
          fill={TINTS[index]}
        />
      ))}
      <path d="M8.08 18.54 10.33 15.59 8.08 13.28Z" fill="#c9d3c2" />
      <path d="M8.08 18.54 5.83 15.59 8.08 13.28Z" fill="#fff" />
    </g>
    <path
      d="M6.5 18.4 C6 21 3.6 21.5 2.4 21.9 S-.6 22 -2 23.2"
      fill="none"
      stroke="#c5d3b8"
      strokeWidth=".06"
    />
    {BOWS.map(([color, x, y, turn]) => (
      <path
        key={color}
        transform={`translate(${x} ${y}) rotate(${turn})`}
        d="M0 0 -.75 -.42V.42ZM0 0 .75 -.42V.42Z"
        fill={color}
      />
    ))}
  </svg>
);

/** The company's kite, flying in the wind. */
export const Kite = ({ className }: { className?: string }) => (
  <LiveObject show="kite" className={className}>
    <FlatKite />
  </LiveObject>
);
