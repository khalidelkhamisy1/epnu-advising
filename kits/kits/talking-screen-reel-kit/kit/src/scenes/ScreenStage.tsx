/**
 * MODE A (default): explain the REAL screen recording, synced to what the speaker says.
 * One Sequence per beat (src/data/beats.ts, generated from refs/beats.json): the window holds the exact screen
 * moment that matches the sentence (action beats then PLAY the recording from the action word); the camera frames the region he talks about and
 * the motion follows the verb of the sentence (references/speech-to-motion.md):
 *   click → pointer glides in + ripple on the word · type → field ring + caret · highlight / number → spotlight ring
 *   steps → numbered section chip · compare / general → wide shot (no invented zoom) · label → callout pill.
 * All times = absolute seconds of the speaker's cut (refs/words.txt). Nothing before INTRO_END (his face opening).
 */
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { MousePointer2 } from "lucide-react";
import { C } from "../theme";
import { ease, k } from "../lib";
import { Camera, cam } from "../components/Camera";
import { Callout, SectionChip } from "../components/Text";
import { SAFE } from "../components/SafeZones";
import { FACE, INTRO_END } from "../data/face";
import { BEATS, RECS, Beat } from "../data/beats";

const PRE = 0.35; // a beat's sequence starts this early so the camera is framed when the word is said
const POST = 0.4;
const WIN_W = SAFE.right - SAFE.left; // the window fills the safe width at "wide"
const ZOOMS = new Set(["click", "type", "highlight", "number", "upload", "export", "delete", "scroll", "steps"]);

type Frame = { s: number; fx: number; fy: number };
const wide = (rec: number): Frame => ({ s: WIN_W / RECS[rec].w, fx: RECS[rec].w / 2, fy: RECS[rec].h / 2 });
const framing = (b: Beat): Frame => {
  const base = wide(b.rec);
  if (!b.box || !ZOOMS.has(b.action)) return base;
  const [x, y, w, h] = b.box;
  const s = Math.max(base.s, Math.min(base.s * 3.2, 760 / Math.max(w, 1), 560 / Math.max(h, 1)));
  return { s, fx: x + w / 2, fy: y + h / 2 };
};

const BeatView: React.FC<{ b: Beat; i: number }> = ({ b, i }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = b.t0 - PRE;
  const t = start + frame / fps;
  const prev = BEATS[i - 1];
  const joined = prev && prev.rec === b.rec && b.t0 - prev.t1 < 1.2; // continuous: camera glides, no fade
  const from = joined ? framing(prev) : wide(b.rec);
  const to = framing(b);
  const moves = [{ at: start, ...from }, cam(start + 0.05, to.s, to.fx, to.fy, 0.75)];
  const rec = RECS[b.rec];
  const first = i === 0 || BEATS[i - 1].t1 < INTRO_END + 0.01;
  const enter = first ? k(t, [INTRO_END - 0.1, INTRO_END + 0.7], [0, 1], ease.out) : 1;
  const fade = joined ? 1 : k(t, [start, start + 0.3], [0, 1]);
  const playing = b.plays && t >= b.at && !(b.playUntil !== null && t >= b.playUntil);
  const still = b.plays && b.endStill && b.playUntil !== null && t >= b.playUntil ? b.endStill : b.hold;
  const ring = b.box ? k(t, [b.t0 + 0.05, b.t0 + 0.35], [0, 1]) * k(t, [b.plays ? b.at + 0.5 : b.t1 + 0.1, b.plays ? b.at + 0.8 : b.t1 + POST], [1, 0]) : 0;
  const spot = ["highlight", "number", "type", "click"].includes(b.action) ? ring : 0;
  const s = to.s;
  const [bx, by, bw, bh] = b.box ?? [0, 0, 0, 0];
  const cx = bx + bw / 2, cy = by + bh / 2;
  const click = b.action === "click" && b.box;
  const ptr = click ? k(t, [b.at - 0.55, b.at - 0.05], [0, 1], ease.inOut) : 0;
  const rip = click ? k(t, [b.at, b.at + 0.55], [0, 1], ease.out) : 0;
  const caret = b.action === "type" && b.box && Math.floor((t - b.t0) * 2.2) % 2 === 0 && t > b.t0 + 0.3;
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <Camera t={t} moves={moves} width={rec.w} height={rec.h} enter={enter} focusY={FACE.focusY}>
        <div style={{ position: "absolute", inset: 0, borderRadius: 22 / s, overflow: "hidden", background: "#000",
          boxShadow: `0 0 ${60 / s}px ${C.neon}66, 0 ${30 / s}px ${80 / s}px rgba(0,0,0,.6)` }}>
          {/* hold the matched frame (the box is valid on it); actions play the recording from the action word on */}
          <Img src={staticFile(still)} style={{ position: "absolute", width: "100%", height: "100%", opacity: playing ? 0 : 1 }} />
          {b.plays && (
            <Sequence from={Math.round((b.at - start) * fps)} layout="none">
              <OffthreadVideo src={staticFile(rec.src)} muted startFrom={Math.round(b.src * fps)}
                style={{ position: "absolute", width: "100%", height: "100%", opacity: playing ? 1 : 0 }} />
            </Sequence>
          )}
        </div>
        {b.box && ring > 0 && (
          <div style={{ position: "absolute", left: bx - 10 / s, top: by - 8 / s, width: bw + 20 / s, height: bh + 16 / s, borderRadius: 12 / s,
            border: `${5 / s}px solid ${C.cyan}`, opacity: ring, scale: `${1.06 - 0.06 * ring}`,
            boxShadow: `0 0 ${24 / s}px ${C.cyan}, 0 0 0 ${4000}px rgba(5,7,26,${0.42 * spot})` }} />
        )}
        {caret && <div style={{ position: "absolute", left: bx + bw + 6 / s, top: by + bh * 0.15, width: 4 / s, height: bh * 0.7, background: C.cyan }} />}
        {click && ptr > 0 && (
          <>
            <div style={{ position: "absolute", left: cx - 60 / s, top: cy - 60 / s, width: 120 / s, height: 120 / s, borderRadius: "50%",
              border: `${4 / s}px solid ${C.neon}`, opacity: rip > 0 ? 1 - rip : 0, scale: `${0.3 + rip}` }} />
            <MousePointer2 size={46 / s} color="white" fill={C.night} strokeWidth={1.6}
              style={{ position: "absolute", left: cx + (1 - ptr) * 220 / s, top: cy + (1 - ptr) * 160 / s, opacity: Math.min(1, ptr * 3), filter: `drop-shadow(0 0 ${8 / s}px ${C.neon})` }} />
          </>
        )}
      </Camera>
    </AbsoluteFill>
  );
};

export const ScreenStage: React.FC = () => {
  const { fps } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  let step = 0;
  return (
    <AbsoluteFill>
      {BEATS.map((b, i) => (
        <Sequence key={i} name={`beat ${i + 1} · ${b.action}`} from={Math.max(0, Math.round((b.t0 - PRE) * fps))}
          durationInFrames={Math.round((b.t1 - b.t0 + PRE + POST + (BEATS[i + 1] && BEATS[i + 1].t0 - b.t1 < 1.2 ? BEATS[i + 1].t0 - b.t1 : 0)) * fps)} premountFor={fps}>
          <BeatView b={b} i={i} />
        </Sequence>
      ))}
      {BEATS.map((b, i) => {
        if (b.action === "steps") step += 1;
        return (
          <React.Fragment key={`o${i}`}>
            {b.action === "steps" && <SectionChip t={t} n={step} title={b.label} from={b.t0} to={b.t1 + 0.2} />}
            {b.label && b.action !== "steps" && <Callout t={t} text={b.label} from={b.at} to={b.t1 + 0.2} color={b.action === "number" ? C.gold : C.cyan} />}
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};
