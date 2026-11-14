/**
 * Starter reel showing every building block wired together:
 * HIS FACE full screen (FaceCam, Root.tsx — that is the hook) → face shrinks to the corner box →
 * app walkthrough (camera + cursor + page) → outro CTA.
 * The demo below was authored at 3.3 s and is shifted to start at INTRO_END (DEMO_SHIFT). In a real project
 * delete the shift and write ABSOLUTE seconds from refs/words.txt (whisper on public/voice.wav) so every
 * click / zoom / highlight lands on the word he says.
 */
import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { C, display } from "../theme";
import { appear, ease, fmt, k, Move } from "../lib";
import { BRAND, PEOPLE, STATS } from "../data/fake";
import { AppShell, BAR_H, BROWSER_H, BROWSER_W, navPos } from "../components/AppShell";
import { Camera, cam } from "../components/Camera";
import { Cursor } from "../components/Cursor";
import { Avatar, Badge, Card, LogoMark } from "../components/ui";
import { Callout, SectionChip } from "../components/Text";
import { SAFE } from "../components/SafeZones";
import { FACE, INTRO_END } from "../data/face";

/** demo only — real projects use absolute times */
const DEMO_SHIFT = INTRO_END - 3.3;

const useAbs = (start: number) => start + useCurrentFrame() / useVideoConfig().fps;

/* ── (no kinetic hook: his face opens the reel) ─────────── */
/* ── Example page (replace with pages rebuilt from the real product) ───────── */
const tone = { green: [C.green, C.greenSoft, TrendingUp], red: [C.red, C.redSoft, TrendingDown], primary: [C.primary, C.primarySoft, Wallet] } as const;

const Dashboard: React.FC<{ t: number }> = ({ t }) => (
  <div style={{ position: "absolute", inset: 0, direction: "rtl" }}>
    <div style={{ position: "absolute", right: 296, top: 96, fontSize: 36, fontWeight: 700, color: C.text }}>Dashboard</div>
    {STATS.map((s, i) => {
      const [col, soft, Icon] = tone[s.tone];
      const at = 5.0 + i * 0.7;
      const hl = k(t, [at, at + 0.2], [0, 1]) * k(t, [at + 1.0, at + 1.3], [1, 0]);
      const a = appear(t, 3.9 + i * 0.08);
      return (
        <Card key={s.label} style={{ left: 1304 - (i + 1) * 409 - i * 20, top: 170, width: 409, height: 150, padding: "22px 24px", opacity: a, translate: `0 ${(1 - a) * 24}px`, boxShadow: hl ? `0 0 0 ${3 * hl}px ${col}, 0 18px 40px ${col}44` : undefined }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 20, color: C.sub }}>{s.label}</span>
            <div style={{ width: 46, height: 46, borderRadius: 12, background: soft, color: col, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon size={24} />
            </div>
          </div>
          <div style={{ marginTop: 14, fontSize: 40, fontWeight: 700, color: col, direction: "ltr", textAlign: "right" }}>
            {fmt(s.value * k(t, [at, at + 0.9], [0, 1]))} <span style={{ fontSize: 20 }}>USD</span>
          </div>
        </Card>
      );
    })}
    {PEOPLE.map((p, i) => {
      const a = appear(t, 4.2 + i * 0.1);
      return (
        <Card key={p.name} style={{ left: 1304 - (i + 1) * 409 - i * 20, top: 350, width: 409, height: 120, padding: 22, display: "flex", alignItems: "center", gap: 16, opacity: a }}>
          <Avatar label={p.name.slice(0, 1)} size={58} color={p.color} />
          <div>
            <div style={{ fontSize: 22, fontWeight: 700, color: C.text }}>{p.name}</div>
            <div style={{ marginTop: 6 }}>
              <Badge color={C.primary} bg={C.primarySoft}># {p.role}</Badge>
            </div>
          </div>
        </Card>
      );
    })}
  </div>
);

/* ── App walkthrough ───────────────────────────── */
const STAGE_START = 3.3;
const CAMERA: Move[] = [
  { at: 0, s: 1.05, fx: 800, fy: 450 },
  cam(4.8, 1.55, 1100, 245 + BAR_H, 0.8), // first stat card
  cam(5.6, 1.55, 670, 245 + BAR_H, 0.6),
  cam(6.3, 1.55, 240, 245 + BAR_H, 0.6),
  cam(7.6, 1.3, 670, 410 + BAR_H, 0.8),
  cam(9.6, 1.05, 800, 450, 0.7),
];
const CURSOR: Move[] = [
  { at: 0, x: 900, y: 700 },
  { at: 4.7, dur: 0.5, x: 1100, y: 250 },
  { at: 5.55, dur: 0.4, x: 670, y: 250 },
  { at: 6.25, dur: 0.4, x: 240, y: 250 },
  { at: 7.5, dur: 0.6, x: 1100, y: 410 },
  { at: 8.8, dur: 0.5, x: navPos(1).x, y: navPos(1).y },
];
const CLICKS = [5.0, 9.35];

const AppStage: React.FC = () => {
  const t = useAbs(STAGE_START);
  const enter = k(t, [3.4, 4.1], [0, 1], ease.out);
  const exit = k(t, [10.0, 10.8], [0, 1], ease.inOut);
  return (
    <AbsoluteFill style={{ opacity: 1 - k(t, [10.6, 11.0], [0, 1]) }}>
      <Camera t={t} moves={CAMERA} width={BROWSER_W} height={BROWSER_H} enter={enter} exit={exit} focusY={FACE.focusY}>
        <AppShell active={0} path="dashboard">
          <Dashboard t={t} />
        </AppShell>
        <div style={{ position: "absolute", left: 0, top: BAR_H, width: BROWSER_W, height: BROWSER_H - BAR_H }}>
          <Cursor t={t} moves={CURSOR} clicks={CLICKS} opacity={k(t, [4.0, 4.3], [0, 1])} scale={0.8} />
        </div>
      </Camera>
      <SectionChip t={t} n={1} title="Dashboard" from={3.9} to={10.0} />
      <Callout t={t} text="⚡ Live numbers" from={7.6} to={9.4} />
    </AbsoluteFill>
  );
};

/* ── Outro ─────────────────────────────────────── */
const Outro: React.FC = () => {
  const t = useAbs(10.6);
  const logo = appear(t, 10.8, 0.7, ease.pop);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: "50%", top: SAFE.top + 300, marginLeft: -110, opacity: logo, scale: `${0.3 + 0.7 * logo}` }}>
        <LogoMark size={220} glow={34} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: SAFE.top + 560, textAlign: "center", fontFamily: display, fontWeight: 700, fontSize: 120, color: C.ink, opacity: appear(t, 11.0, 0.5), textShadow: `0 0 40px ${C.neon}` }}>
        {BRAND.name}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: SAFE.top + 760, display: "flex", justifyContent: "center", opacity: appear(t, 11.6, 0.5) }}>
        <div style={{ padding: "22px 50px", borderRadius: 999, background: `linear-gradient(90deg, ${C.neon}, ${C.magenta})`, color: "white", fontFamily: display, fontSize: 46, fontWeight: 700, boxShadow: `0 0 40px ${C.neon}`, direction: "rtl" }}>
          {BRAND.cta}
        </div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: SAFE.top + 900, textAlign: "center", fontFamily: display, fontSize: 38, color: C.inkDim, opacity: appear(t, 11.9, 0.5), direction: "rtl" }}>
        {BRAND.ctaSub}
      </div>
    </AbsoluteFill>
  );
};

export const ExampleReel: React.FC = () => {
  const { fps } = useVideoConfig();
  return (
    <Sequence name="Demo (shifted to INTRO_END)" from={Math.round(DEMO_SHIFT * fps)} layout="none">
      <Sequence name="App walkthrough" from={Math.round(STAGE_START * fps)} durationInFrames={Math.round(7.8 * fps)} premountFor={fps}>
        <AppStage />
      </Sequence>
      <Sequence name="Outro" from={Math.round(10.6 * fps)} premountFor={fps}>
        <Outro />
      </Sequence>
    </Sequence>
  );
};
