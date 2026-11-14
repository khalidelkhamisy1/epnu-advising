import React from "react";
import { AbsoluteFill, Composition, staticFile, useVideoConfig } from "remotion";
import { Audio } from "@remotion/media";
import { Background } from "./components/Background";
import { SafeZones } from "./components/SafeZones";
import { FaceCam } from "./components/FaceCam";
import { ScreenStage } from "./scenes/ScreenStage";
// MODE B (rebuild the UI in code — product promos with private data): import { ExampleReel } from "./scenes/ExampleReel";
import { DURATION } from "./data/face";

type Props = { readonly showSafe: boolean; readonly withAudio: boolean };

/** Frame shared by every cut: background + screen scenes + the speaker (full → corner box) + his raw voice. */
const Reel: React.FC<Props> = ({ showSafe, withAudio }) => {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "#05071A" }}>
      <Background />
      <ScreenStage /> {/* MODE A: the real screen recording explained on his words — swap for your rebuilt-UI scenes in MODE B */}
      <FaceCam />
      {/* his voice exactly as recorded (cut only) — never processed, never replaced by TTS */}
      {withAudio && <Audio src={staticFile("voice.wav")} premountFor={fps} />}
      {showSafe && <SafeZones />}
    </AbsoluteFill>
  );
};

const frames = Math.ceil(DURATION * 30);

export const RemotionRoot: React.FC = () => (
  <>
    {/* 9:16 Reels / TikTok / Shorts — the default deliverable. DURATION (src/data/face.ts) = voice length + ~1 s */}
    <Composition id="Reel" component={Reel} durationInFrames={frames} fps={30} width={1080} height={1920} defaultProps={{ showSafe: false, withAudio: false }} />
    {/* 16:9 only when asked — FaceCam rects in data/face.ts must then be re-set for 1920×1080 */}
    <Composition id="Wide" component={Reel} durationInFrames={frames} fps={30} width={1920} height={1080} defaultProps={{ showSafe: false, withAudio: false }} />
  </>
);
