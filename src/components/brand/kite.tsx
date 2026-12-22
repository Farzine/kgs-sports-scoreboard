import Image from "next/image";
import poster from "@/assets/sports/kite.webp";
import { LiveObject } from "./live-object";

/** Someone flies the company's kite. The picture is 9 wide and 10 high. */
export const Kite = ({ className }: { className?: string }) => (
  <LiveObject show="kite" className={className}>
    <Image
      src={poster}
      alt=""
      unoptimized
      priority
      className="size-full object-contain"
    />
  </LiveObject>
);
