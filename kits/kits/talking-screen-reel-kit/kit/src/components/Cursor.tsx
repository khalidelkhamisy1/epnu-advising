import React from "react";
import { C } from "../theme";
import { k, Move, track, ease } from "../lib";

/** Animated pointer. Coordinates are in the parent's coordinate space. */
export const Cursor: React.FC<{
  t: number;
  moves: Move[];
  clicks: number[];
  opacity?: number;
  scale?: number;
}> = ({ t, moves, clicks, opacity = 1, scale = 1 }) => {
  const x = track(t, moves, "x", ease.inOut);
  const y = track(t, moves, "y", ease.inOut);
  // press dip
  let press = 0;
  let ripple = -1;
  for (const c of clicks) {
    const d = t - c;
    if (d > -0.12 && d < 0.2) press = Math.max(press, d < 0 ? k(d, [-0.12, 0], [0, 1]) : k(d, [0, 0.2], [1, 0]));
    if (d >= 0 && d < 0.6) ripple = d / 0.6;
  }
  return (
    <div style={{ position: "absolute", left: 0, top: 0, opacity, pointerEvents: "none", zIndex: 50 }}>
      {ripple >= 0 && (
        <div
          style={{
            position: "absolute",
            left: x - 40 * scale,
            top: y - 40 * scale,
            width: 80 * scale,
            height: 80 * scale,
            borderRadius: "50%",
            border: `${3 * scale}px solid ${C.neon}`,
            background: `${C.neon}22`,
            opacity: 1 - ripple,
            scale: `${0.3 + ripple * 0.9}`,
          }}
        />
      )}
      <svg
        width={34 * scale}
        height={40 * scale}
        viewBox="0 0 34 40"
        style={{
          position: "absolute",
          left: x - 4 * scale,
          top: y - 3 * scale,
          scale: `${1 - press * 0.18}`,
          transformOrigin: "4px 3px",
          filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.35))",
        }}
      >
        <path
          d="M4 3 L4 31 L11.5 24 L16.5 35.5 L21.5 33.3 L16.6 22 L27 22 Z"
          fill="#111"
          stroke="white"
          strokeWidth={2.4}
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};
