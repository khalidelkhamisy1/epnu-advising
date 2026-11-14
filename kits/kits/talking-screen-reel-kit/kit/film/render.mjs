// Seekable film renderer: every frame comes from window.renderAt(t) in headless Chrome (CODE-FILM-METHOD rule 5).
// Env: CHROME (browser path), MOTION_LIBS (folder with node_modules, served at /libs/), ffmpeg on PATH.
//   node render.mjs stills <job> <round> <t1> <t2> ...     out/<round>/*.png + sheet.jpg
//   node render.mjs seam   <job> <round> <t1> <t2> ...     each t and the frames right before and after it
//   node render.mjs purity <job> <t1> <t2> ...             same frame fresh, after other frames, after a reload
//   node render.mjs video  <job> <name>                    frames 0..N-1 to out/<name>-silent.mp4
//   node render.mjs mux    <job> <name> <audio.wav>        out/<name>.mp4 with loudness from film.json
//   node render.mjs --selftest
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (b) => createHash("sha1").update(b).digest("hex").slice(0, 12);
const stamp = (t) => t.toFixed(3).padStart(7, "0");
const frameCount = (f) => Math.round(f.dur * f.fps);
const snap = (f, t) => Math.max(0, Math.min(frameCount(f) - 1, Math.round(t * f.fps))) / f.fps;  // always a real frame, never frame N

function serve(root) {
  const libs = process.env.MOTION_LIBS;
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    const base = url.startsWith("/libs/") && libs ? libs : root;
    const rel = url.startsWith("/libs/") ? url.slice(6) : url.slice(1) || "index.html";
    const file = path.resolve(base, rel);
    if (!file.startsWith(path.resolve(base)) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(file));
  });
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r(server)));
}

async function open(job) {
  const film = JSON.parse(readFileSync(path.join(job, "film.json"), "utf8"));
  const server = await serve(job);
  const port = 9300 + (process.pid % 500);
  const chrome = spawn(process.env.CHROME, ["--headless", `--remote-debugging-port=${port}`, "--hide-scrollbars", "--mute-audio",
    "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", `--user-data-dir=${mkdtempSync(path.join(os.tmpdir(), "film-"))}`, "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 75 && !target; i++) {
    await sleep(200);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch {}
  }
  if (!target) { chrome.kill(); server.close(); throw new Error("chrome did not start: check CHROME"); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0; const wait = new Map();
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: film.w, height: film.h, deviceScaleFactor: 1, mobile: false });
  const load = async () => {
    await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/index.html?capture=1` });
    for (let i = 0; i < 150; i++) {  // ready means ready: fonts and assets, set by index.html
      await sleep(100);
      if (await evalJs("window.__ready === true").catch(() => false)) return;
    }
    throw new Error("page never set window.__ready");
  };
  const shot = async (t) => {
    await evalJs(`Promise.resolve(window.renderAt(${t})).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))`);
    return Buffer.from((await send("Page.captureScreenshot", { format: "png", fromSurface: true })).result.data, "base64");
  };
  const close = () => { ws.close(); chrome.kill(); server.close(); };
  return { film, load, shot, close };
}

function sheet(files, dir, film) {
  if (files.length < 2) return;
  const cols = film.h > film.w ? 6 : 4, w = film.h > film.w ? 270 : 480, h = Math.round((w * film.h) / film.w / 2) * 2;
  const scaled = files.map((_, i) => `[${i}]scale=${w}:${h}[s${i}]`).join(";");
  const layout = files.map((_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join("|");
  execFileSync("ffmpeg", ["-v", "error", "-y", ...files.flatMap((f) => ["-i", f]), "-filter_complex",
    `${scaled};${files.map((_, i) => `[s${i}]`).join("")}xstack=inputs=${files.length}:layout=${layout}:fill=black`, "-q:v", "3", path.join(dir, "sheet.jpg")]);
  console.log(`sheet: ${path.join(dir, "sheet.jpg")}`);
}

async function stills(job, round, times) {
  const p = await open(job);
  try {
    await p.load();
    const dir = path.join(job, "out", round), files = [];
    mkdirSync(dir, { recursive: true });
    for (const raw of times) {
      const t = snap(p.film, raw), file = path.join(dir, `t${stamp(t)}.png`);
      writeFileSync(file, await p.shot(t)); files.push(file);
    }
    sheet(files, dir, p.film);
    console.log(`${files.length} stills in ${dir}`);
  } finally { p.close(); }
}

async function seam(job, round, times) {
  const { fps } = JSON.parse(readFileSync(path.join(job, "film.json"), "utf8"));
  await stills(job, round, times.flatMap((t) => [t - 1 / fps, t, t + 1 / fps]));
}

async function purity(job, times) {
  const p = await open(job), bad = [];
  try {
    const last = snap(p.film, p.film.dur), mid = snap(p.film, p.film.dur / 2);
    for (const raw of times) {
      const t = snap(p.film, raw);
      await p.load(); const fresh = sha(await p.shot(t));
      await p.shot(last); await p.shot(mid); const after = sha(await p.shot(t));
      await p.load(); const again = sha(await p.shot(t));
      if (fresh !== after || fresh !== again) bad.push(t);
      console.log(`t=${t.toFixed(3)} fresh ${fresh} after-others ${after} reload ${again} ${fresh === after && fresh === again ? "ok" : "DIFFERENT"}`);
    }
  } finally { p.close(); }
  if (bad.length) throw new Error(`frame depends on history or randomness at t=${bad.join(", ")}`);
  console.log("purity ok");
}

async function video(job, name) {
  const p = await open(job);
  const out = path.join(job, "out"); mkdirSync(out, { recursive: true });
  const file = path.join(out, `${name}-silent.mp4`), n = frameCount(p.film);
  const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(p.film.fps), "-c:v", "png", "-i", "-",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "14", "-movflags", "+faststart", file], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((r, x) => ff.on("close", (c) => (c ? x(new Error(`ffmpeg ${c}`)) : r())));
  try {
    await p.load();
    for (let f = 0; f < n; f++) {  // frames 0..N-1, never frame N
      if (!ff.stdin.write(await p.shot(f / p.film.fps))) await new Promise((r) => ff.stdin.once("drain", r));
      if (f % 60 === 0) console.log(`frame ${f}/${n}`);
    }
  } finally { ff.stdin.end(); p.close(); }
  await done;
  console.log(`${file}: ${n} frames`);
}

function mux(job, name, wav) {
  const { loudness = -14 } = JSON.parse(readFileSync(path.join(job, "film.json"), "utf8"));
  const out = path.join(job, "out", `${name}.mp4`);
  // two passes: measure, then one fixed gain. A one-pass loudnorm fell 8 LU short on sparse hits.
  const log = spawnSync("ffmpeg", ["-hide_banner", "-i", wav, "-af", "ebur128=framelog=quiet", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const gain = loudness - Number(log.match(/I: +(-?[\d.]+) LUFS/)[1]);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", path.join(job, "out", `${name}-silent.mp4`), "-i", wav, "-c:v", "copy",
    "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=0.79:level=false,aresample=48000`, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out]);
  console.log(out);
}

async function selftest() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "film-selftest-"));
  const page = (draw) => `<!doctype html><canvas id=c width=64 height=64 style="position:fixed;inset:0"></canvas><script>
    const x = c.getContext("2d"); window.renderAt = (t) => { ${draw} }; window.__ready = true;</script>`;
  const make = (name, draw) => {
    const job = path.join(dir, name); mkdirSync(job);
    writeFileSync(path.join(job, "film.json"), JSON.stringify({ w: 64, h: 64, fps: 10, dur: 1 }));
    writeFileSync(path.join(job, "index.html"), page(draw));
    return job;
  };
  const good = make("good", 'x.fillStyle = "#123"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#fc0"; x.fillRect(t * 50, 8, 8, 8);');
  await purity(good, [0.2, 0.7]);
  await seam(good, "s1", [0.5]);
  if (!existsSync(path.join(good, "out", "s1", "sheet.jpg"))) throw new Error("no contact sheet");
  await video(good, "v");
  const frames = execFileSync("ffprobe", ["-v", "error", "-count_packets", "-select_streams", "v", "-show_entries", "stream=nb_read_packets",
    "-of", "csv=p=0", path.join(good, "out", "v-silent.mp4")], { encoding: "utf8" }).trim().replace(/,/g, "");
  if (frames !== "10") throw new Error(`expected 10 frames, got ${frames}`);
  // planted defects: both must be caught, or this check is a ritual
  const random = make("random", 'x.fillStyle = "#123"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#fc0"; x.fillRect(Math.random() * 50, 8, 8, 8);');
  const history = make("history", 'window.n = (window.n || 0) + 1; x.fillStyle = "#123"; x.fillRect(0, 0, 64, 64); x.fillStyle = "#fc0"; x.fillRect(window.n * 4, 8, 8, 8);');
  for (const [job, name] of [[random, "unseeded random"], [history, "accumulated state"]]) {
    let caught = false;
    try { await purity(job, [0.5]); } catch { caught = true; }
    if (!caught) throw new Error(`planted ${name} not caught`);
  }
  console.log("selftest ok: purity, seam sheet, 10 frames, 2 planted defects caught");
}

const [cmd, job, ...rest] = process.argv.slice(2);
const nums = (a) => a.map(Number);
try {
  if (cmd === "--selftest") await selftest();
  else if (cmd === "stills") await stills(job, rest[0], nums(rest.slice(1)));
  else if (cmd === "seam") await seam(job, rest[0], nums(rest.slice(1)));
  else if (cmd === "purity") await purity(job, nums(rest));
  else if (cmd === "video") await video(job, rest[0]);
  else if (cmd === "mux") mux(job, rest[0], rest[1]);
  else { console.error("usage: see the top of render.mjs"); process.exitCode = 2; }
} catch (e) { console.error(`FAIL ${e.message}`); process.exitCode = 1; }
