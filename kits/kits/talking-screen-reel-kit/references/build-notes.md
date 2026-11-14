# Build notes (Remotion) — patterns and lessons

## His face (FaceCam)
- `Root.tsx` = Background → system scenes → `FaceCam` → `<Audio voice.wav>` (his raw cut voice). `FaceCam` reads
  `data/face.ts` (INTRO_END, HIDE, OUTRO_FULL_AT, rects) and plays `public/face.mp4` muted with `OffthreadVideo`.
- Nothing of the system before INTRO_END; the AppStage window enters (3D tilt) during the 0.8 s shrink.
- Camera: pass `focusY={FACE.focusY}` while the box is on screen.
- Times = absolute seconds of his cut = `refs/words.txt` from `public/voice.wav`.
- Verify: frames at INTRO_END ± 0.3 and at every HIDE edge, render loudness = voice (+3 LU mono→stereo), same peak.

## Architecture
```
src/
  data/fake.ts            all invented data + BRAND (name on screen, spoken form, domain, CTA)
  theme.ts                fonts + world colours + sampled product colours
  lib.ts                  k() clamped interpolate on seconds, appear(), track() keyframe tracks, fmt(), arabicDigits()
  components/             Background, AppShell, Camera, Cursor, SafeZones, Text (Kinetic/SectionChip/Callout), ui
  pages/                  one component per real screen: ({t, enter, …}) => absolute layout, exports target coords
  scenes/                 Hook, Problem, Intro, AppStage (pages+camera+cursor), Outro
  Root.tsx                Reel (1080×1920) + Wide (1920×1080), props {showSafe, withAudio}
```
- Work in **absolute seconds** (`t = sceneStart + frame/fps`) so values match `refs/words.txt` directly.
- Pages receive `t` and an `enter` time; they stagger their own entrance (`appear(t, enter + i*0.07)`).
- `AppStage` holds `SCHEDULE` (page by time), `CAMERA` (cam(at, s, fx, fy, dur)), `CURSOR` moves and
  `CLICKS`. A page can be reused with a mode (e.g. Projects "create" vs "delete").
- Elements that must leave the browser (drag ghost, cursor) are rendered in a free layer inside the
  camera transform but outside the browser's `overflow:hidden`. Elements that pop out of the screen
  (PDF sheet, Excel badge) are rendered at stage level in screen coordinates.

## Timing recipe
- Count-ups start at the word; highlights glow 0.2 s in, hold ~1 s, fade 0.3 s.
- Cursor arrives 0.2–0.4 s before its click; click = word time. Button `pressed` dip around the click.
- Page switch right after the click (≈0.15 s); modal opens 0.15 s after its button click.
- Camera moves 0.6–0.9 s, start ~0.3 s before the word so the region is framed when it is said.
- Scene handoff: the outgoing story scene must be gone (≤ 0.4 s fade) before the window covers it —
  overlapping the intro text with the incoming window looked messy.

## Lessons (bugs found in review)
- Labels under illustrations wrapped onto two lines → `whiteSpace: nowrap` and enough width.
- A side panel zoom left half the frame empty → frame the panel's centre, not the page edge.
- Rows sliding in from −50 px × index overlapped the row above (ghosting) → small offsets (≤ 24 px).
- Brand rename (it happened mid-job once): grep for the old name in components, scenes, AppShell URL, outro URL, PDF header.
- macOS screen-recording names contain U+202F before AM/PM → use globs.
- Whisper renders the brand and some dialect words wrong; never copy transcript spelling to the screen.
- Keep CSS animations out; everything from `useCurrentFrame()`.
- `scale`, `translate`, `rotate` style props; one `transform` string only for camera/perspective.

## Quality
- `render_hq.sh`: `--image-format=png --codec=h264 --crf=12 --x264-preset=slow --pixel-format=yuv420p
  --audio-bitrate=320k`; `MASTER=1` adds ProRes 422 HQ. Size guard: Reel must be 1080×1920.
- 30 fps default (60 fps only if asked: change `fps` and re-check times — everything is in seconds).
