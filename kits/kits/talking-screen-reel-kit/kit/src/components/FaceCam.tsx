import React from "react";
import { OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "../theme";
import { ease, k, track } from "../lib";
import { FACE, FACE_MOVES, HIDE } from "../data/face";

const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/**
 * His face: full-screen opening scene → shrinks into the corner box for the system explanation.
 * No text, stickers or effects ON his face (his rule: the take itself only gets cutting).
 * During every HIDE window (a look-down while he speaks) the box slides out to the left and returns.
 * The video is muted — the voice plays from public/voice.wav in Root.tsx.
 */
export const FaceCam: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const p = track(t, FACE_MOVES, "p", ease.inOut);
  const r = {
    x: lerp(FACE.full.x, FACE.pip.x, p),
    y: lerp(FACE.full.y, FACE.pip.y, p),
    w: lerp(FACE.full.w, FACE.pip.w, p),
    h: lerp(FACE.full.h, FACE.pip.h, p),
  };
  // slide fully out BEFORE the look-down starts and come back after it ends
  const hide = HIDE.reduce((m, [a, b]) => Math.max(m, Math.min(k(t, [a - 0.4, a], [0, 1], ease.inOut), k(t, [b, b + 0.4], [1, 0], ease.inOut))), 0);
  const dx = -hide * (r.x + r.w + 80);
  const radius = FACE.radius * p;
  const border = FACE.border * p;
  return (
    <div
      style={{
        position: "absolute",
        left: r.x + dx,
        top: r.y,
        width: r.w,
        height: r.h,
        borderRadius: radius,
        padding: border,
        background: p > 0 ? `linear-gradient(135deg, ${C.neon}, ${C.cyan})` : "transparent",
        boxShadow: p > 0 ? `0 0 ${36 * p}px ${C.neon}88, 0 ${18 * p}px ${40 * p}px rgba(0,0,0,${0.55 * p})` : undefined,
        zIndex: 50,
      }}
    >
      <div style={{ width: "100%", height: "100%", borderRadius: Math.max(0, radius - border), overflow: "hidden", background: "#000" }}>
        <OffthreadVideo
          src={staticFile("face.mp4")}
          muted
          style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: `50% ${lerp(50, FACE.objY, p)}%` }}
        />
      </div>
    </div>
  );
};
