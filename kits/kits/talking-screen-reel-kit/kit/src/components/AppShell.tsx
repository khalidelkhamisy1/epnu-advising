import React from "react";
import * as Icons from "lucide-react";
import { Bell, Globe } from "lucide-react";
import { C, ui } from "../theme";
import { BRAND, NAV, USER } from "../data/fake";
import { Avatar, LogoMark, Wordmark } from "./ui";

/**
 * Generic desktop-app frame: browser chrome + sidebar + top bar.
 * STARTING POINT ONLY — rebuild it to match the real product exactly (refs/ui-spec.md):
 * sidebar side & width, logo block, nav order/labels/icons, active-item style, top-bar
 * contents, radius, shadows, colours. Copy UI labels verbatim; never copy data.
 */
export const BROWSER_W = 1600;
export const BROWSER_H = 900;
export const BAR_H = 44;
export const APP_H = BROWSER_H - BAR_H;
export const SIDEBAR_W = 260;
export const CONTENT_W = BROWSER_W - SIDEBAR_W;

/** Centre of nav item i in APP coordinates (RTL: sidebar on the right). */
export const navPos = (i: number) => ({ x: CONTENT_W + SIDEBAR_W / 2, y: 120 + i * 58 + 24 });

export const AppShell: React.FC<{
  active: number;
  path: string;
  rtl?: boolean;
  children?: React.ReactNode;
  overlay?: React.ReactNode;
}> = ({ active, path, rtl = true, children, overlay }) => {
  const sideX = rtl ? CONTENT_W : 0;
  const contentX = rtl ? 0 : SIDEBAR_W;
  return (
    <div
      style={{
        width: BROWSER_W,
        height: BROWSER_H,
        borderRadius: 18,
        overflow: "hidden",
        background: C.appBg,
        boxShadow: `0 40px 120px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.08), 0 0 80px ${C.neon}40`,
        fontFamily: ui,
        position: "relative",
      }}
    >
      <div style={{ height: BAR_H, background: "#E9EAF4", display: "flex", alignItems: "center", padding: "0 18px", gap: 8, borderBottom: `1px solid ${C.line}` }}>
        {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => (
          <div key={c} style={{ width: 13, height: 13, borderRadius: "50%", background: c }} />
        ))}
        <div style={{ marginLeft: 420, width: 520, height: 28, borderRadius: 8, background: "white", fontSize: 15, color: C.sub, display: "flex", alignItems: "center", justifyContent: "center", direction: "ltr" }}>
          🔒 {BRAND.domain}/{path}
        </div>
      </div>
      <div style={{ position: "absolute", top: BAR_H, left: 0, width: BROWSER_W, height: APP_H }}>
        <div style={{ position: "absolute", left: sideX, top: 0, width: SIDEBAR_W, height: APP_H, background: "white", borderInlineStart: `1px solid ${C.line}`, direction: rtl ? "rtl" : "ltr" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "26px 24px 0" }}>
            <LogoMark size={40} />
            <Wordmark size={28} />
          </div>
          {NAV.map((n, i) => {
            const on = i === active;
            const Icon = (Icons as unknown as Record<string, React.FC<{ size?: number }>>)[n.icon] ?? Icons.Circle;
            return (
              <div
                key={n.path}
                style={{
                  position: "absolute",
                  top: 120 + i * 58,
                  left: 14,
                  right: 14,
                  height: 48,
                  borderRadius: 12,
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  padding: "0 16px",
                  fontSize: 19,
                  fontWeight: on ? 700 : 500,
                  color: on ? C.primary : C.sub,
                  background: on ? C.primarySoft : "transparent",
                }}
              >
                <Icon size={22} />
                {n.label}
              </div>
            );
          })}
          <div style={{ position: "absolute", left: 24, right: 24, top: APP_H - 80, height: 48, borderRadius: 12, background: "#F4F5FB", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, fontSize: 17, color: C.text, fontWeight: 600 }}>
            <Globe size={20} /> English
          </div>
        </div>
        <div style={{ position: "absolute", left: contentX, top: 0, width: CONTENT_W, height: 64, borderBottom: `1px solid ${C.line}`, background: "rgba(255,255,255,0.7)" }}>
          <div style={{ position: "absolute", [rtl ? "left" : "right"]: 24, top: 12, display: "flex", alignItems: "center", gap: 14, direction: "ltr" }}>
            <span style={{ fontSize: 18, fontWeight: 600, color: C.text }}>{USER.name}</span>
            <Avatar label={USER.initial} size={40} />
            <Bell size={24} color={C.text} />
          </div>
        </div>
        <div style={{ position: "absolute", left: contentX, top: 0, width: BROWSER_W, height: APP_H }}>{children}</div>
        {overlay}
      </div>
    </div>
  );
};
