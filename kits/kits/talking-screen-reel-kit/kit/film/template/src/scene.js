// TEMPLATE: one film. draw(t) computes every object from t alone; nothing carries over between frames.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (x) => 1 - (1 - clamp(x)) ** 3;
export const mulberry32 = (s) => () => {  // the only source of randomness in a film
  s = (s + 0x6d2b79f5) | 0; let z = Math.imul(s ^ (s >>> 15), 1 | s);
  z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
};
export const beatFrame = (n, bpm, fps) => Math.round((n * 60 / bpm) * fps);  // from time, rounded once; never add rounded frames

let film, ctx, sparks;
export async function setup(f) {
  film = f;
  const c = document.body.appendChild(document.createElement("canvas"));
  c.width = f.w; c.height = f.h; ctx = c.getContext("2d");
  const r = mulberry32(f.seed ?? 1);
  sparks = Array.from({ length: 40 }, () => ({ a: r() * 6.283, v: 120 + r() * 360 }));
}

export function draw(t) {
  const { w, h } = film, hit = film.events?.[0]?.t ?? 1;
  ctx.globalAlpha = ease(t * 2);
  ctx.fillStyle = "#0b0d12"; ctx.fillRect(0, 0, w, h);
  const y = t < hit ? h * .2 + (h * .3) * (t / hit) ** 2 : h * .5;
  ctx.fillStyle = "#e8e8e8"; ctx.beginPath(); ctx.arc(w / 2, y, 60, 0, 6.283); ctx.fill();
  const a = t - hit;  // closed form: each spark's place is a function of the time since its burst
  if (a > 0) for (const s of sparks) {
    ctx.globalAlpha = clamp(1 - a * 1.5);
    ctx.fillRect(w / 2 + Math.cos(s.a) * s.v * a, h / 2 + Math.sin(s.a) * s.v * a + 300 * a * a, 6, 6);
  }
  ctx.globalAlpha = 1;  // canvas state left behind is history: reset it
}
