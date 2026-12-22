import { describe, expect, it } from "vitest";
import { flight } from "@/lib/physics";
import { shot, TABLE } from "./table-tennis";

describe("a table tennis rally", () => {
  it("stays legal for 500 shots, whatever the players try", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let from = { x: -(TABLE.long / 2 + 0.16), y: 0.95, z: 0.1 };
    for (let i = 0; i < 500; i++) {
      const { out, up, end } = shot(from, random);
      const net = flight(out.from, out.speed, -from.x / out.speed.x);
      // The whole ball passes above the net, by less than a lob.
      expect(net.y - 0.02).toBeGreaterThan(TABLE.high + TABLE.net);
      expect(net.y).toBeLessThan(TABLE.high + 0.8);
      // It lands on the other half, inside the lines.
      expect(Math.sign(up.from.x)).toBe(-Math.sign(from.x));
      expect(Math.abs(up.from.x)).toBeLessThan(TABLE.long / 2);
      expect(Math.abs(up.from.z)).toBeLessThan(TABLE.wide / 2);
      // It jumps up, and is met behind the table before it drops below it.
      expect(up.speed.y).toBeGreaterThan(0);
      expect(Math.abs(end.x)).toBeGreaterThan(TABLE.long / 2);
      expect(end.y).toBeGreaterThan(TABLE.high);
      from = end;
    }
  });
});
