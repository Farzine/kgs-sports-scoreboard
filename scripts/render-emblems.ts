/**
 * Takes the pictures in src/assets/sports from the 3D models, so that the small
 * emblems and the moving objects are the same thing. Run it after a model has
 * changed: npx tsx scripts/render-emblems.ts [chrome|msedge]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
// Comes with tsx, which runs this file.
import { build } from "esbuild";
import { SPORTS } from "@/sports";

const FOLDER = "src/assets/sports";
/** Large, and small for everything up to 64 pixels wide. */
const SIZES = { "": 512, "-small": 144 };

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

function save(name: string, url: string) {
  const file = Buffer.from(url.split(",")[1]!, "base64");
  writeFileSync(`${FOLDER}/${name}.webp`, file);
  console.log(`${name}.webp, ${Math.round(file.length / 1024)} kB`);
}
interface Poses {
  still(sport: string, sizes: number[]): string[];
  kitePoster(): Promise<string>;
}
for (const sport of SPORTS) {
  const urls = await page.evaluate(
    ([name, sizes]) => (window as unknown as Poses).still(name, sizes),
    [sport, Object.values(SIZES)] as [string, number[]],
  );
  Object.keys(SIZES).forEach((suffix, i) => save(sport + suffix, urls[i]!));
}
save(
  "kite",
  await page.evaluate(() => (window as unknown as Poses).kitePoster()),
);
await browser.close();
