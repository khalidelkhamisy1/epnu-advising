// Usage: node scripts/stills.mjs <CompositionId> <t1> <t2> ... [--safe]
// Renders review stills (PNG) at the given seconds into out/stills/ and a contact sheet out/stills/sheet.jpg.
// --safe draws the reels safe-zone overlay (red = forbidden, green = safe box). Review EVERY beat before rendering.
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";
const args = process.argv.slice(2);
const safe = args.includes("--safe");
const [id, ...rest] = args.filter((a) => a !== "--safe");
const times = rest.map(Number);
const inputProps = { showSafe: safe, withAudio: false };
fs.mkdirSync("out/stills", { recursive: true });
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
const composition = await selectComposition({ serveUrl, id, inputProps });
const files = [];
for (const t of times) {
  const output = `out/stills/${id}_t${t}.png`;
  await renderStill({ serveUrl, composition, frame: Math.min(composition.durationInFrames - 1, Math.round(t * composition.fps)), output, imageFormat: "png", inputProps });
  files.push(output);
  console.log("ok", t);
}
const cols = composition.height > composition.width ? 5 : 3;
const w = composition.height > composition.width ? 360 : 640;
if (files.length > 1) {
  // explicit layout: works for any number of stills (grid=CxR needs exactly C×R inputs)
  const h = Math.round((w * composition.height) / composition.width / 2) * 2;
  const inputs = files.map((f) => `-i "${f}"`).join(" ");
  const scaled = files.map((_, i) => `[${i}]scale=${w}:${h}[s${i}]`).join(";");
  const labels = files.map((_, i) => `[s${i}]`).join("");
  const layout = files.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join("|");
  execSync(`ffmpeg -v error -y ${inputs} -filter_complex "${scaled};${labels}xstack=inputs=${files.length}:layout=${layout}:fill=black" -q:v 3 out/stills/sheet.jpg`);
  console.log("sheet: out/stills/sheet.jpg");
}
