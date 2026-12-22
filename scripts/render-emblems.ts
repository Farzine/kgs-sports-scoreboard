/**
 * Takes the pictures in public/brand/sports from the 3D models, so that the
 * small emblems and the moving objects are the same thing. Run it after a
 * model has changed: npx tsx scripts/render-emblems.ts [chrome|msedge]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
// Comes with tsx, which runs this file.
import { build } from "esbuild";
import { SPORTS } from "@/sports";

const FOLDER = "public/brand/sports";

const { outputFiles } = await build({
  entryPoints: ["scripts/emblem-poses.ts"],
  bundle: true,
  write: false,
  format: "iife",
});
const browser = await chromium.launch({ channel: process.argv[2] });
const page = await browser.newPage();
await page.addScriptTag({ content: outputFiles[0]!.text });
mkdirSync(FOLDER, { recursive: true });
for (const sport of SPORTS) {
  const url = await page.evaluate(
    (name) =>
      (
        window as unknown as { still(sport: string, size: number): string }
      ).still(name, 512),
    sport,
  );
  const file = Buffer.from(url.split(",")[1]!, "base64");
  writeFileSync(`${FOLDER}/${sport}.webp`, file);
  console.log(`${sport}.webp, ${Math.round(file.length / 1024)} kB`);
}
await browser.close();
