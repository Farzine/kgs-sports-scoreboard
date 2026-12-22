import Image from "next/image";
import poster from "@/assets/sports/kite.webp";
import { cn } from "@/lib/utils";
import { LiveObject } from "./live-object";

/** The company's kite, flying in the wind. */
export const Kite = ({ className }: { className?: string }) => (
  <LiveObject show="kite" className={className}>
    <Image
      src={poster}
      alt=""
      unoptimized
      priority
      className={cn(
        "size-full object-contain",
        // Phones keep the picture, so it moves a little by itself.
        "max-md:animate-float",
      )}
    />
  </LiveObject>
);
