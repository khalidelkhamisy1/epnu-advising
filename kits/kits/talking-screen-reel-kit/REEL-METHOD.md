# Reel Method - a person talking + a screen recording -> one explainer reel

The talking take gets **cutting only**; the screen recording is **understood** (OCR of every state + reading the
frames); every spoken sentence is **matched** to the screen moment and region it is about, and the motion is
picked from the verb that is said. The reel opens on the speaker's face as a full scene, then the face shrinks
into a corner box and the explanation continues on the screen, synced word by word to the speaker's own voice.

Output: MP4 **1080x1920, 30 fps, H.264 High CRF 12 + AAC 320k** (16:9 only if asked).
Folders per job: `<job>/cut/` (the talking take) and `<job>/reel/` (Remotion project copied from `kit/`).

## Roles
- **Orchestrator** (main AI session): runs every script, reads every sheet and still, edits the beat plan and the
  data files, renders. It is the only file editor.
- **Owner**: supplies takes + recordings, approves the beat plan for a public reel, approves the final MP4.
- Sub-agents are optional and read-only (an inventory or a code review); none is needed for a normal job.

## Rules (each with its *Why:*)
1. **The talking take = cutting only.** No title, sticker, frame, zoom-punch or effect on the face. Its only
   motion: full scene -> corner box (and back for a last line said into the lens).
   *Why:* graphics on a face read as cheap and hide the person the viewer came to trust.
2. **Voice exactly as recorded** - raw audio, 15-20 ms fades at cuts. No EQ / high-pass / loudness normalisation
   / gain / voice isolation / denoise / room tone / reverb. If the take was recorded with an OS voice-isolation
   mode (exact digital silence between words, `energy.py` = -180), leave it and suggest a standard mic mode next time.
   *Why:* every processing pass was heard as noise or as a "not clean" voice; the raw take was always preferred.
3. **Last complete take** of every sentence and paragraph; never an early start + a late end; an earlier take
   only for words no later take has (list each join). Drop doubled words, restarts, Whisper junk (stock
   subtitle-credit phrases), other people talking in the room (about -45 dB p95, `levels.py`). Never clip a word
   (pads 0.07 s before, 0.12-0.2 s after); verify by transcribing the cut.
   *Why:* the last take is the one the speaker meant; mixed takes sound stitched.
4. **No visible script-reading.** Every silent run of 0.4 s or more where the eyelids drop (lid ratio under 0.85
   of a mid-take lens stretch, never the hook as the reference: hook eyes are wide, so everything reads "down")
   is cut from face and voice together at cut time (`trim_lookdowns.py`), checked by eye on crop sheets every
   0.25 s. Short eye drops while speaking stay: the opening ends before the first one, and the corner box stays
   put. Never slide or hide the box on many windows (a box that comes and goes was rejected as distracting);
   one hide at a section change at most. Swapping look-down frames mid-speech breaks lip sync.
   *Why:* a speaker reading notes loses the viewer's trust, and a jumpy box loses them faster.
5. **Mirror** only when the owner asks or the take is a selfie-style take of the owner (`{{MIRROR_SPEAKER}}`).
   Never mirror the screen recording or graphics.
   *Why:* a selfie camera shows a mirrored face the speaker is used to; text and UI must read correctly.
6. **The screen is understood before anything is animated** (`references/speech-to-motion.md` section 1), and
   **every beat is about what is said at that moment**: the right screen moment, the right region, the motion
   that matches the verb, triggered on the word. No random zooms, no region the speaker does not name.
   *Why:* motion that does not follow the words is decoration; it makes the explanation harder, not easier.
7. **Hold, then play**: a beat shows the exact matched frame (so the ring sits on its target); action beats play
   the recording from the action word to show the result.
   *Why:* a ring on a moving frame drifts off its target.
8. **Opening = the face, centred, from frame 0** for the hook line, then the **corner box** top-left 280x350 at
   (60, 280); UI framed under it (`focusY` 940). Landscape take: FULL 1080x870 at y 525, plain edge. Portrait take:
   FULL = a big copy of the box (4:5, 720x900 at (180, 500), same frame and radius), so face, shoulders and shirt
   show as in the box; the same frame for a closing line said into the lens, CTA under it. Show a still mockup
   before rendering a framing change.
   *Why:* the face sells the hook; a wide frame on a portrait take crops to the face alone, which looked wrong.
9. **Reels safe zones**: key content inside x 60-1020 x y 260-1480; nothing important at x > 940 below y 1000.
   UI text on screen >= 26 px.
   *Why:* the platform UI covers the edges; smaller text is unreadable on a phone.
10. **Private data**: if the recording shows real customers / amounts / phones / e-mails and the reel is public,
    blur them or switch to Mode B (rebuild the UI with invented data). Ask when unsure.
    *Why:* a public video is permanent; one leaked phone number cannot be taken back.
11. **On-screen claims come from approved sources.** Every number, price, date or promise written on screen
    (labels, callouts, CTA) is either said by the speaker or listed in the job's approved-claims list
    (`{{CLAIMS_SOURCE}}`). Nothing is invented.
    *Why:* a polished video with a wrong fact does more damage than no video.
12. **No "done" without looking.** Review stills at every beat before the final render; deliver = send the MP4 +
    path + a review report: timestamps inspected, issues found, fixes applied, open concerns, the face-visible
    share, every cross-take join, unclear words, any sentence whose screen moment does not exist in the recording.
    *Why:* an agent's "looks great" is worthless until it has inspected the rendered frames.
13. **Pace by trimming pauses, never by speeding the voice.** Every silence between sentences over 0.3 s keeps
    0.25 s (half on each side), face and voice cut together on frame edges (`cut/tighten.py`), at cut time
    before any timing is written. Aim under 60 s; if the trimmed take is still far over, ask the owner before the
    beat plan: one full reel, two parts, or a short cut (list what each drops).
    *Why:* a short reel has a better chance to spread; a sped-up voice sounds fake, long pauses sound slow.
14. **App screens whole and still.** Show the full phone or desktop screen with a fixed camera, no zoom that
    crops; a desktop screen sits in a browser window (traffic lights + an empty address bar, no invented URL).
    Find the real tap moments in the recording and move a pointer to each pressed button with a click ripple
    on the tap; one pointer on screen at a time. A ring marks what is said, with a light dim only.
    *Why:* the viewer must see the whole product and where to press; a cropped zoom hides both.
15. **Background stays quiet**: brand shapes and glows, no grid or code-glyph texture behind a screen.
    *Why:* a busy background competes with the UI the viewer is reading.
16. **Before any fix that costs a render, give the owner the options ranked by cost and time, and wait for a
    pick.** Work on the version the owner names; when the owner says wait, wait.
    *Why:* a render spent on the wrong fix costs time and tokens and still is not what the owner wanted.

## Workflow
**0 - Intake** - talking take(s) (some OS recording names contain a narrow no-break space before AM/PM -> use
globs), screen recording(s), the speech language, who the speaker is (mirroring), CTA if any, approved claims.
Renders need disk: check free space first (>= 3 GB).

**1 - Cut the talking take** - `references/talking-cut.md`. Ends with `cut/aroll.mp4` (1340x1080 face-tracked,
cut) + `cut/edit_voice.wav` (raw) + `cut/gaze.json`. Cut silent reading pauses (rule 4), then trim the pauses
(rule 13): `{{PYTHON}} kit/scripts/cut/tighten.py cut/aroll.mp4 cut/edit_voice.wav cut/tight` and import from
`cut/tight/`, so `words.txt` and every beat time are written once.

**2 - New reel project + understand the screen**
```bash
bash kit/scripts/new_project.sh <job>/reel                    # kit copy + npm i
cd <job>/reel && bash scripts/import_face.sh ../cut           # public/face.mp4, public/voice.wav, refs/words.txt
{{PYTHON}} scripts/screen/index_screen.py rec1.mov [rec2.mov] --out refs/screen   # states + OCR boxes + sheets
```
Read every `refs/screen/sheet_*.jpg`, write `refs/screen-notes.md` (`references/speech-to-motion.md` section 1).

**3 - Match speech <-> screen -> beat plan**
Copy the project lexicon to `refs/lexicon.json` (stop words, spoken -> on-screen terms, verb roots; see
`templates/lexicon.json`), then:
```bash
{{PYTHON}} scripts/screen/match_beats.py refs/words.txt refs/screen/index.json refs/beats_auto.json --intro <INTRO_END>
```
Open `refs/beats_review.md`; for every beat check the screen moment + box on the frames (`refs/screen/frames/`),
fix `src_t` / `box` / `action`, add `label` (the speaker's key words) and `at` (trigger word time), split or merge
beats so each sentence has exactly one focus -> save as `refs/beats.json`. Add the product's spoken <-> written
names to `refs/lexicon.json`. Then:
```bash
{{PYTHON}} scripts/screen/beats_to_ts.py refs/beats.json refs/screen/index.json   # public/screen/*, src/data/beats.ts
```
Set `INTRO_END`, `HIDE`, optional `OUTRO_FULL_AT` in `src/data/face.ts` (from `cut/gaze.json` + sheets).

**4 - Build** - `Root.tsx` = Background -> `ScreenStage` (Mode A, real recording) -> `FaceCam` -> the voice.
Usually no code changes beyond the data files; add a kinetic headline / outro CTA scene only where the speaker
says it. **Mode B** (product promo, private data, or a recording too low-quality to zoom): rebuild the UI in code
with invented data - `references/ui-fidelity.md`, `data-scrub.md`, `motion-recipes.md`, `build-notes.md`,
`scenes/ExampleReel.tsx` - still timed on `refs/words.txt`.

**5 - Review** (rules 11 and 12)
```bash
npx tsc --noEmit
python scripts/reel_check.py                     # claims (refs/claims.txt or said), blocked words, assets, label length
node scripts/stills.mjs Reel $(python scripts/reel_check.py --times) --safe   # every beat, trigger, cut and HIDE edge
```
On every still: the ring is on what is said right then, the face is never looking down, nothing in the red
zones, the corner box does not cover the focus, labels do not wrap. Also sample just before and after every
transition: a broken transition can sit between two regular samples.

**6 - Render + deliver**
```bash
bash scripts/render_hq.sh Reel <name>
```
`render_hq.sh` refuses to render while `reel_check.py` has findings, and writes `out/<name>-contact.jpg` (30 tiles of
the render): read it. ffprobe: 1080x1920, duration about voice + 1 s, audio present; loudness = the voice (+3 LU
only from mono -> stereo), same peak. Fill the review report in `JOB.md`, then `python scripts/reel_check.py
--deliver` must say ok before the MP4 is sent.

## Failure lessons (generic)
- A label that wrapped onto two lines -> `whiteSpace: nowrap` and enough width.
- A side-panel zoom left half the frame empty -> frame the panel's centre, not the page edge.
- Rows sliding in from far offsets overlapped the row above -> keep entrance offsets small (<= 24 px).
- A brand renamed mid-job left the old name in a URL bar -> grep every component for the old name.
- Whisper spells brand and dialect words wrong -> never copy transcript spelling to the screen.
- CSS animations rendered inconsistently -> everything is driven by `useCurrentFrame()`.
- A cut after the timings were written -> shift every absolute time (word list, beat times, durations) through
  one time map (`tighten.py` `map_time`), never by hand.
- Media replaced while a render was reading it -> stop the render before touching `public/`.
- Two pointers on screen at once -> each pointer leaves before the next tap's approach starts.
- The MP4 is often over 30 MB: a phone chat may not take it; send a compressed copy for phone review.
- Every Remotion bundle (stills or render) copies `public/` into TEMP and never removes it; with a long face take
  that filled the disk (34 GB) mid-review -> clear `remotion-*` and `puppeteer_dev_chrome_profile-*` from TEMP
  after each run, and keep >= 3 GB free.
- On a portrait take shot from below, `gaze.py` reads every frame as "down" -> judge on the face sheet; the pause
  trim already removes silent reading pauses.
- Whisper can drop a whole stretch of words in `refs/words.txt` -> look for gaps over 3 s and fill them from `tx.py`.
- A render stopped on a frame-fetch timeout from a big face video -> retry once; a lighter `face.mp4` (CRF 18,
  1 s keyframes) if it repeats.
- `stills.mjs` takes times separated by spaces, not commas.
- A `//` comment inside a one-line JSX style object comments out the rest of the line -> no inline comments there.
- The next reel of a series: copy the last job's `reel/` (theme, background, face box, scenes) and link its
  `node_modules` (directory junction) instead of a fresh 450 MB install.

## Files
- `kit/scripts/cut/` - the talking take: `order_clips`, `silence_cut` (plan/build, `--hflip`), `phrases_tx`, `tx`,
  `levels`, `energy`, `natural_voice`, `gaze`, `trim_lookdowns`, `facecmp` / `eyecmp` / `lookdown`, `reframe`,
  `tighten` (pause trim + time map).
- `kit/scripts/screen/` - understanding the screen: OCR engine (`{{OCR_ENGINE}}`), `index_screen.py`,
  `match_beats.py`, `beats_to_ts.py`.
- `kit/src/` - `Root.tsx`, `scenes/ScreenStage.tsx` (Mode A), `components/FaceCam.tsx`, `data/face.ts`,
  `data/beats.ts` (generated), `Camera` (`focusY`), `Text` (SectionChip, Callout, Kinetic), `Background`,
  `SafeZones`, `Cursor`, `AppShell` + `ui` + `data/fake.ts` + `scenes/ExampleReel.tsx` (Mode B).
- `kit/scripts/` - `new_project`, `import_face`, `transcribe`, `stills` (contact sheet any count), `render_hq`,
  `extract_frames`, `color_at`, `compare`, `scrub_check`.
- `references/` - `speech-to-motion.md` (matching + motion table), `talking-cut.md`, `script-writing.md` (when there
  is no take yet), `reels-layout.md`, `build-notes.md`, Mode B: `ui-fidelity.md`, `data-scrub.md`, `motion-recipes.md`.
- `templates/` - `SKILL.md` (project skill), `lexicon.json` (speech language), `reel-job.md` (per-job plan + review report).

## Needs
Node 22+ and `npm i` (Remotion 4.0.533, about 450 MB per job), ffmpeg, Bash (Git Bash on Windows), Python
`{{PYTHON}}` with numpy, scipy, opencv, mediapipe 0.10.14, soundfile, Pillow (about 800 MB as a venv).
- **Whisper** (`{{WHISPER_CMD}}`, model `{{WHISPER_MODEL}}`): whisper.cpp's `whisper-cli`, or `kit/scripts/whisper_fw.py`
  (faster-whisper, any OS) with `WHISPER_PY` = a Python that has faster-whisper.
- **OCR** (`{{OCR_ENGINE}}`): macOS -> `ocr.swift` (Apple Vision); Windows -> `ocr_win.ps1` (Windows.Media.Ocr, built
  in; the speech language's OCR capability must be installed). `index_screen.py` picks by OS.
- **Environment** for every command: `PYTHONUTF8=1` (Windows otherwise reads and prints non-Latin text in the
  local code page), `WHISPER_CMD`, `WHISPER_MODEL`, `WHISPER_LANG`, optional `WHISPER_PY`, `OCR_LANGS`, `PYTHON`.
- `.ps1` files stay pure ASCII (Windows PowerShell 5.1 reads BOM-less files in the local code page): write non-Latin
  ranges as `\uXXXX`.
- Check the install: `python kit/scripts/selftest.py` (generated media; 10 checks; face scripts need a real take).
Renders are PNG-frame based: keep >= 3 GB free; run them in the background.
Remotion licence: free for individuals and teams up to 3; check its terms for larger teams.
