import React from "react";
import { useVideoConfig } from "remotion";
import { Move, track } from "../lib";
import { SAFE } from "./SafeZones";

/** One camera keyframe: at `at` seconds, ease over `dur` to scale `s` looking at (fx, fy) in BROWSER coordinates. */
export const cam = (at: number, s: number, fx: number, fy: number, dur = 0.8): Move => ({ at, dur, s, fx, fy });

/**
 * Puts a fixed-size desktop UI (e.g. a 1600×900 browser) into the frame and moves a virtual
 * camera over it. In 9:16 the focus point lands on SAFE.centerY so the zoomed region always
 * sits inside the reels safe box. Keep `s` high enough that body text is ≥ 26 px on screen
 * (UI font 20 px × s ≥ 1.3).
 */
export const Camera: React.FC<{
  t: number;
  moves: Move[];
  width: number;
  height: number;
  enter?: number; // 0..1 entrance (tilt + scale)
  exit?: number; // 0..1 exit (shrink)
  focusY?: number; // 9:16 focus line; pass FACE.focusY while his corner box is on screen
  children: React.ReactNode;
}> = ({ t, moves, width, height, enter = 1, exit = 0, focusY, children }) => {
  const { width: VW, height: VH } = useVideoConfig();
  const vertical = VH > VW;
  const cx = VW / 2;
  const cy = vertical ? (focusY ?? SAFE.centerY) : VH / 2;
  const s = track(t, moves, "s") * (0.72 + 0.28 * enter) * (1 - 0.6 * exit);
  const fx = track(t, moves, "fx");
  const fy = track(t, moves, "fy");
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        transformOrigin: "0 0",
        transform: `translate(${cx - fx * s}px, ${cy - fy * s}px) scale(${s}) perspective(2400px) rotateX(${(1 - enter) * 18}deg)`,
        opacity: enter,
      }}
    >
      {children}
    </div>
  );
};
