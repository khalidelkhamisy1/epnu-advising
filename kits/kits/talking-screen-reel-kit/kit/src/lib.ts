import { Easing, interpolate } from "remotion";

export const ease = {
  out: Easing.bezier(0.16, 1, 0.3, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  in: Easing.bezier(0.7, 0, 0.84, 0),
  pop: Easing.bezier(0.34, 1.56, 0.64, 1),
  linear: (x: number) => x,
};

/** Clamped interpolation on absolute seconds. */
export const k = (
  t: number,
  input: number[],
  output: number[],
  easing: (x: number) => number = ease.out,
) =>
  interpolate(t, input, output, {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });

/** 0→1 appear starting at `at` over `dur` seconds. */
export const appear = (t: number, at: number, dur = 0.5, easing = ease.out) =>
  k(t, [at, at + dur], [0, 1], easing);

/** Window: fades in at `a`, out at `b`. */
export const win = (t: number, a: number, b: number, fade = 0.3) =>
  Math.min(k(t, [a, a + fade], [0, 1]), k(t, [b - fade, b], [1, 0]));

export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export const arabicDigits = (s: string) =>
  s.replace(/[0-9]/g, (d) => "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669"[Number(d)]);

export type Move = { at: number; dur?: number; [key: string]: number | undefined };

/** Piecewise eased value over a list of keyframe moves. */
export const track = (t: number, moves: Move[], key: string, easing = ease.inOut) => {
  let v = moves[0][key] as number;
  for (let i = 1; i < moves.length; i++) {
    const m = moves[i];
    const target = m[key];
    if (target === undefined) continue;
    const dur = m.dur ?? 0.6;
    if (t <= m.at) break;
    v = interpolate(t, [m.at, m.at + dur], [v, target], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing,
    });
  }
  return v;
};
