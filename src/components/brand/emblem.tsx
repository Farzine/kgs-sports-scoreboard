import Image, { type StaticImageData } from "next/image";
import chess from "@/assets/sports/chess.webp";
import chessSmall from "@/assets/sports/chess-small.webp";
import darts from "@/assets/sports/darts.webp";
import dartsSmall from "@/assets/sports/darts-small.webp";
import fifa from "@/assets/sports/fifa.webp";
import fifaSmall from "@/assets/sports/fifa-small.webp";
import nfs from "@/assets/sports/nfs.webp";
import nfsSmall from "@/assets/sports/nfs-small.webp";
import tableTennis from "@/assets/sports/table-tennis.webp";
import tableTennisSmall from "@/assets/sports/table-tennis-small.webp";
import { cn } from "@/lib/utils";
import type { Sport } from "@/sports";

// Imported files get an address that never changes its content, so a browser
// fetches each one once.
const PICTURES: Record<
  Sport,
  [large: StaticImageData, small: StaticImageData]
> = {
  fifa: [fifa, fifaSmall],
  chess: [chess, chessSmall],
  nfs: [nfs, nfsSmall],
  darts: [darts, dartsSmall],
  "table-tennis": [tableTennis, tableTennisSmall],
};

/** The sport's object, as a picture of its 3D model. */
export function Emblem({
  sport,
  className,
  large = false,
}: {
  sport: Sport;
  className?: string;
  /** For places wider than 70 pixels. */
  large?: boolean;
}) {
  return (
    <Image
      src={PICTURES[sport][large ? 0 : 1]}
      alt=""
      unoptimized
      loading={large ? "eager" : "lazy"}
      className={cn("size-12 shrink-0 object-contain", className)}
    />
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
