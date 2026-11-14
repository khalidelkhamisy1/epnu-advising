import React from "react";
import { useVideoConfig } from "remotion";
import { C, display } from "../theme";
import { appear, arabicDigits, ease, k } from "../lib";
import { SAFE } from "./SafeZones";

/** Word-by-word kinetic line (blur + rise). words: [text, spokenAt(sec), color?] */
export const Kinetic: React.FC<{
  t: number;
  words: [string, number, string?][];
  size?: number;
  top: number;
  out?: number;
}> = ({ t, words, size = 96, top, out = 1e9 }) => {
  const { width } = useVideoConfig();
  const pad = width < 1200 ? SAFE.left + 10 : 100;
  const o = k(t, [out, out + 0.35], [1, 0]);
  return (
    <div
      style={{
        position: "absolute",
        left: pad,
        right: width < 1200 ? width - SAFE.rightX + 10 : 100,
        top,
        display: "flex",
        justifyContent: "center",
        flexWrap: "wrap",
        gap: `0 ${size * 0.26}px`,
        direction: "rtl",
        fontFamily: display,
        fontWeight: 700,
        fontSize: size,
        lineHeight: 1.3,
        textAlign: "center",
        opacity: o,
      }}
    >
      {words.map(([w, at, color], i) => {
        const a = appear(t, at, 0.45, ease.out);
        return (
          <span
            key={i}
            style={{
              color: color ?? C.ink,
              opacity: a,
              translate: `0 ${(1 - a) * 40}px`,
              filter: `blur(${(1 - a) * 10}px)`,
              textShadow: color ? `0 0 30px ${color}AA` : `0 0 24px ${C.neon}55`,
            }}
          >
            {w}
          </span>
        );
      })}
    </div>
  );
};

/** Numbered section chip (Arabic-Indic numerals), top of the safe box. */
export const SectionChip: React.FC<{ t: number; n: number; title: string; from: number; to: number }> = ({ t, n, title, from, to }) => {
  const { width, height } = useVideoConfig();
  if (t < from - 0.1 || t > to + 0.5) return null;
  const a = appear(t, from, 0.5) * k(t, [to, to + 0.35], [1, 0]);
  const vertical = height > width;
  return (
    <div
      style={{
        position: "absolute",
        right: vertical ? width - SAFE.right : 44,
        top: vertical ? SAFE.top + 10 : 18,
        display: "flex",
        alignItems: "center",
        gap: 16,
        direction: "rtl",
        opacity: a,
        translate: `${(1 - a) * 40}px 0`,
        zIndex: 100,
      }}
    >
      <div
        style={{
          width: 64,
          height: 64,
          borderRadius: 18,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: display,
          fontWeight: 700,
          fontSize: 32,
          color: "white",
          background: `linear-gradient(135deg, ${C.neon}, ${C.magenta})`,
          boxShadow: `0 0 26px ${C.neon}`,
        }}
      >
        {arabicDigits(String(n).padStart(2, "0"))}
      </div>
      <div
        style={{
          padding: "10px 24px",
          borderRadius: 16,
          background: "rgba(8,10,34,0.78)",
          border: `1px solid ${C.neon}66`,
          fontFamily: display,
          fontSize: 38,
          fontWeight: 600,
          color: C.ink,
        }}
      >
        {title}
      </div>
    </div>
  );
};

/** Neon pill callout, bottom of the safe box (never in the reels bottom zone). */
export const Callout: React.FC<{ t: number; text: string; from: number; to: number; color?: string }> = ({ t, text, from, to, color = C.cyan }) => {
  const { width, height } = useVideoConfig();
  if (t < from - 0.1 || t > to + 0.4) return null;
  const a = appear(t, from, 0.45, ease.pop) * k(t, [to, to + 0.3], [1, 0]);
  const vertical = height > width;
  return (
    <div
      style={{
        position: "absolute",
        left: vertical ? SAFE.left : 0,
        right: vertical ? width - SAFE.rightX : 0,
        top: vertical ? SAFE.bottom - 120 : undefined,
        bottom: vertical ? undefined : 34,
        display: "flex",
        justifyContent: "center",
        zIndex: 100,
      }}
    >
      <div
        style={{
          padding: "16px 38px",
          borderRadius: 999,
          background: "rgba(8,10,34,0.85)",
          border: `2px solid ${color}`,
          boxShadow: `0 0 40px ${color}88`,
          fontFamily: display,
          fontWeight: 700,
          fontSize: vertical ? 46 : 40,
          color: C.ink,
          direction: "rtl",
          textAlign: "center",
          opacity: a,
          scale: `${0.7 + 0.3 * a}`,
        }}
      >
        {text}
      </div>
    </div>
  );
};
