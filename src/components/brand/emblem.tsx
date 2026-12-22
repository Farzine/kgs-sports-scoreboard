import Image from "next/image";
import { cn } from "@/lib/utils";
import type { Sport } from "@/sports";

/** The sport's object, as a picture of its 3D model. */
export function Emblem({
  sport,
  className,
  large = false,
}: {
  sport: Sport;
  className?: string;
  /** For places wider than 100 pixels. */
  large?: boolean;
}) {
  const size = large ? 512 : 96;
  return (
    <Image
      src={`/brand/sports/${sport}.webp`}
      alt=""
      width={size}
      height={size}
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
