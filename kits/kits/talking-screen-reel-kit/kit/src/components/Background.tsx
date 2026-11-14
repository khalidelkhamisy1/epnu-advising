import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "../theme";

/** 8-point star (khatam) outline centered at (cx,cy). */
export const starPath = (cx: number, cy: number, r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.76;
    pts.push(`${cx + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`);
  }
  return `M${pts.join("L")}Z`;
};

const PARTICLES = new Array(60).fill(0).map((_, i) => ({
  x: random(`px${i}`),
  y: random(`py${i}`),
  s: 1.5 + random(`ps${i}`) * 3,
  sp: 6 + random(`pv${i}`) * 22,
  o: 0.25 + random(`po${i}`) * 0.6,
  hue: random(`ph${i}`) > 0.5 ? C.cyan : C.neon,
}));

export const Background: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width: VW, height: VH } = useVideoConfig();
  const t = frame / fps;

  return (
    <AbsoluteFill style={{ background: C.night, overflow: "hidden" }}>
      {/* base gradient */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(1200px 700px at 50% 38%, #18155A 0%, ${C.deep} 45%, ${C.night} 100%)`,
        }}
      />
      {/* geometric arabic star lattice */}
      <svg
        width={VW}
        height={VH}
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.16,
          translate: `${(t * 6) % 120}px ${(t * 3) % 120}px`,
        }}
      >
        <defs>
          <pattern id="khatam" width={120} height={120} patternUnits="userSpaceOnUse" x={-120} y={-120}>
            <path d={starPath(60, 60, 34)} fill="none" stroke={C.neon} strokeWidth={1.2} />
            <path d={starPath(60, 60, 18)} fill="none" stroke={C.cyan} strokeWidth={0.8} />
            <path d="M60 26 L60 0 M60 94 L60 120 M26 60 L0 60 M94 60 L120 60" stroke={C.neon} strokeWidth={0.8} />
            <path d="M84 36 L120 0 M36 84 L0 120 M36 36 L0 0 M84 84 L120 120" stroke={C.neon} strokeWidth={0.5} opacity={0.6} />
          </pattern>
          <radialGradient id="fadeMask" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor="white" stopOpacity="0.15" />
            <stop offset="60%" stopColor="white" stopOpacity="1" />
            <stop offset="100%" stopColor="white" stopOpacity="0.4" />
          </radialGradient>
          <mask id="m">
            <rect width={VW + 300} height={VH + 300} x={-150} y={-150} fill="url(#fadeMask)" />
          </mask>
        </defs>
        <rect x={-150} y={-150} width={VW + 400} height={VH + 400} fill="url(#khatam)" mask="url(#m)" />
      </svg>

      {/* perspective floor grid */}
      <div
        style={{
          position: "absolute",
          left: -600,
          right: -600,
          bottom: -260,
          height: 620,
          transform: "perspective(700px) rotateX(64deg)",
          transformOrigin: "50% 100%",
          backgroundImage: `linear-gradient(${C.neon}55 1.5px, transparent 1.5px), linear-gradient(90deg, ${C.neon}55 1.5px, transparent 1.5px)`,
          backgroundSize: "80px 80px",
          backgroundPosition: `0 ${(t * 40) % 80}px`,
          maskImage: "linear-gradient(to top, black 10%, transparent 90%)",
          WebkitMaskImage: "linear-gradient(to top, black 10%, transparent 90%)",
          opacity: 0.55,
        }}
      />

      {/* glowing orbs */}
      <div
        style={{
          position: "absolute",
          width: 760,
          height: 760,
          borderRadius: "50%",
          left: VW * 0.68 + Math.sin(t * 0.3) * 80,
          top: -260 + Math.cos(t * 0.25) * 60,
          background: `radial-gradient(circle, ${C.magenta}55 0%, transparent 65%)`,
          filter: "blur(20px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 820,
          height: 820,
          borderRadius: "50%",
          left: -320 + Math.cos(t * 0.22) * 90,
          top: VH * 0.48 + Math.sin(t * 0.3) * 50,
          background: `radial-gradient(circle, ${C.cyan}38 0%, transparent 65%)`,
          filter: "blur(24px)",
        }}
      />

      {/* particles */}
      {PARTICLES.map((p, i) => {
        const y = (((p.y * VH - t * p.sp) % VH) + VH) % VH;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: p.x * VW,
              top: y,
              width: p.s,
              height: p.s,
              borderRadius: "50%",
              background: p.hue,
              opacity: p.o * (0.6 + 0.4 * Math.sin(t * 2 + i)),
              boxShadow: `0 0 ${p.s * 4}px ${p.hue}`,
            }}
          />
        );
      })}

      {/* vignette */}
      <AbsoluteFill
        style={{
          background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};
