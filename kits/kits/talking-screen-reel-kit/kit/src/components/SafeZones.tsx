import React from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";

/**
 * Safe zones for 1080×1920 Reels / TikTok / Shorts.
 * - TOP    0..SAFE.top        : app header / username — nothing important.
 * - BOTTOM SAFE.bottom..1920  : caption, music line, CTA bar — nothing important.
 * - RIGHT  x > SAFE.rightX when y > SAFE.rightFromY : like/comment/share buttons.
 * Key content (UI focus, text, cursor action) lives in the box SAFE.left..SAFE.right × SAFE.top..SAFE.bottom.
 */
export const SAFE = {
  top: 260,
  bottom: 1480,
  left: 60,
  right: 1020,
  rightX: 940,
  rightFromY: 1000,
  centerY: 860, // optical centre of the safe box — camera focus point
};

/** Debug overlay — enable with --props='{"showSafe":true}' for review stills. Never in the final render. */
export const SafeZones: React.FC = () => {
  const { width, height } = useVideoConfig();
  const hatch = "repeating-linear-gradient(45deg, rgba(255,0,80,0.28) 0 12px, rgba(255,0,80,0.12) 12px 24px)";
  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 9999 }}>
      <div style={{ position: "absolute", left: 0, top: 0, width, height: SAFE.top, background: hatch }} />
      <div style={{ position: "absolute", left: 0, top: SAFE.bottom, width, height: height - SAFE.bottom, background: hatch }} />
      <div style={{ position: "absolute", left: SAFE.rightX, top: SAFE.rightFromY, width: width - SAFE.rightX, height: SAFE.bottom - SAFE.rightFromY, background: hatch }} />
      <div
        style={{
          position: "absolute",
          left: SAFE.left,
          top: SAFE.top,
          width: SAFE.right - SAFE.left,
          height: SAFE.bottom - SAFE.top,
          border: "3px dashed rgba(0,255,170,0.8)",
        }}
      />
    </AbsoluteFill>
  );
};
