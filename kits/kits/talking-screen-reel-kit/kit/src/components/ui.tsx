import React from "react";
import { C, display, ui } from "../theme";
import { starPath } from "./Background";
import { BRAND } from "../data/fake";

export const Card: React.FC<{
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ style, children }) => (
  <div
    style={{
      background: C.card,
      borderRadius: 16,
      border: `1px solid ${C.line}`,
      boxShadow: "0 4px 18px rgba(30,34,90,0.06)",
      position: "absolute",
      ...style,
    }}
  >
    {children}
  </div>
);

export const Badge: React.FC<{
  color: string;
  bg: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ color, bg, children, style }) => (
  <span
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 6,
      background: bg,
      color,
      fontSize: 15,
      fontWeight: 600,
      padding: "4px 12px",
      borderRadius: 999,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    {children}
  </span>
);

export const Btn: React.FC<{
  children: React.ReactNode;
  primary?: boolean;
  style?: React.CSSProperties;
  pressed?: number;
}> = ({ children, primary, style, pressed = 0 }) => (
  <div
    style={{
      position: "absolute",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      height: 44,
      borderRadius: 12,
      fontSize: 17,
      fontWeight: 600,
      background: primary ? C.primary : C.card,
      color: primary ? "white" : C.text,
      border: primary ? "none" : `1px solid ${C.line}`,
      boxShadow: primary ? `0 8px 20px ${C.primary}44` : "none",
      scale: `${1 - pressed * 0.06}`,
      ...style,
    }}
  >
    {children}
  </div>
);

export const Avatar: React.FC<{
  label: string;
  size?: number;
  color?: string;
  style?: React.CSSProperties;
}> = ({ label, size = 48, color = C.primary, style }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: "50%",
      background: `linear-gradient(135deg, ${color}, ${color}BB)`,
      color: "white",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: size * 0.4,
      fontWeight: 700,
      flexShrink: 0,
      ...style,
    }}
  >
    {label}
  </div>
);

export const Progress: React.FC<{ value: number; color?: string; height?: number }> = ({
  value,
  color = C.primary,
  height = 8,
}) => (
  <div style={{ height, borderRadius: height, background: "#ECEDF6", overflow: "hidden", direction: "rtl" }}>
    <div style={{ width: `${value}%`, height: "100%", borderRadius: height, background: color }} />
  </div>
);

export const Field: React.FC<{
  label: string;
  value?: React.ReactNode;
  focus?: number;
  style?: React.CSSProperties;
  placeholder?: string;
}> = ({ label, value, focus = 0, style, placeholder }) => (
  <div style={{ position: "absolute", ...style }}>
    <div style={{ fontSize: 15, color: C.sub, marginBottom: 8, fontWeight: 500 }}>{label}</div>
    <div
      style={{
        height: 48,
        borderRadius: 12,
        border: `1.5px solid ${focus > 0.5 ? C.primary : C.line}`,
        boxShadow: focus > 0.5 ? `0 0 0 4px ${C.primary}22` : "none",
        background: "#FAFAFE",
        display: "flex",
        alignItems: "center",
        padding: "0 16px",
        fontSize: 18,
        fontWeight: 500,
        color: value ? C.text : "#A9ACC6",
      }}
    >
      {value || placeholder}
    </div>
  </div>
);

/** Typewriter: returns the visible substring. */
export const typed = (s: string, t: number, at: number, cps = 22) => {
  const n = Math.max(0, Math.floor((t - at) * cps));
  return s.slice(0, n);
};

export const LogoMark: React.FC<{ size?: number; glow?: number; draw?: number }> = ({
  size = 44,
  glow = 0,
  draw = 1,
}) => (
  <svg width={size} height={size} viewBox="0 0 100 100" style={{ overflow: "visible" }}>
    <defs>
      <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor={C.cyan} />
        <stop offset="55%" stopColor={C.neon} />
        <stop offset="100%" stopColor={C.magenta} />
      </linearGradient>
    </defs>
    <path
      d={starPath(50, 50, 46)}
      fill="url(#lg)"
      fillOpacity={Math.max(0, (draw - 0.6) / 0.4)}
      stroke="url(#lg)"
      strokeWidth={4}
      pathLength={1}
      strokeDasharray={1}
      strokeDashoffset={1 - draw}
      style={{ filter: glow ? `drop-shadow(0 0 ${glow}px ${C.neon})` : undefined }}
    />
    <path d={starPath(50, 50, 24)} fill="none" stroke="white" strokeWidth={5} opacity={draw} />
    <circle cx={50} cy={50} r={7} fill="white" opacity={draw} />
  </svg>
);

export const Wordmark: React.FC<{ size?: number; color?: string }> = ({ size = 26, color = C.text }) => (
  <span style={{ fontFamily: display, fontWeight: 700, fontSize: size, color, letterSpacing: 0, direction: BRAND.nameIsLatin ? "ltr" : "rtl" }}>{BRAND.name}</span>
);

export const uiFont: React.CSSProperties = { fontFamily: ui };
