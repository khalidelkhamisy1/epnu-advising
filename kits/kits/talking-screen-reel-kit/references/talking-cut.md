# The talking take — cutting only (no graphics, voice untouched)

Written for "he" (the speaker); the same for any speaker. Mirror (`--hflip`) only the user's own takes or when asked.

All scripts: `<skill>/kit/scripts/cut/`. Python = `{{PYTHON}}` (has numpy / scipy / opencv / mediapipe 0.10.14 /
soundfile). Work in `<job>/cut/`. Times below: `src` = seconds in the raw clip, `edit` = seconds in the cut.

## 1 · Clips → transcript
```bash
cd <job>/cut
cp <take 1> c1.mov                                     # glob if the name has a narrow no-break space
{{PYTHON}} $CUT/order_clips.py c*.mov             # order = number in name → recording time → name (content decides)
ffmpeg -v error -y -i c1.mov -ac 1 -ar 16000 c1_r16.wav
{{WHISPER_CMD}} -m {{WHISPER_MODEL}} -f c1_r16.wav -l ar -np -osrt -of c1_seg      # rough segments
{{PYTHON}} $CUT/silence_cut.py plan --clip c1.mov c1_r16.wav --out cuts_raw.json            # speech runs (energy)
{{PYTHON}} $CUT/phrases_tx.py cuts_raw.json phrases.json > phrases.txt                      # one line per phrase
```
Whisper on short phrases invents junk (stock subtitle credits, "subscribe", "thanks", "music") — check
the energy before trusting it. Whisper timestamps drift on long files: anchor on `phrases.txt` and `tx.py` windows.

## 2 · Keep list = last complete take
- Read `phrases.txt` top to bottom, group the attempts of each sentence, keep the **last complete** one.
  Restarts ("imagine you... imagine you are trying...") → keep only the full last run. A run he redid as a whole = one block.
- Doubtful words / where exactly a repeat starts: `tx.py c1_r16.wav 13.5-16.5 376.7-379.6` (word-level), and
  `tx.py … --prompt "expected words"` only when the unprompted text is close.
- Repeats INSIDE one energy segment exist (a phrase said twice in one run): split windows with
  `tx.py` and start after the dip (`energy.py c1_r16.wav 376.7 379.6`; −180 = exact silence).
- Doubled words ("and change.. and change") → keep the second. A word that only re-introduces the subject he just named → cut.
- Background voices: `levels.py cuts.json --below -40` → p95 ≈ −45 dB or lower = someone else in the room → drop.
- Pads: start ~0.07 s before the word, end 0.12–0.2 s after (+0.08 at sentence ends). Put the list in a small
  `mkcuts.py` (src start, src end, note) that writes `cuts.json` and prints the edit clock with each line's start.

## 3 · Build (mirrored) + raw voice + verify
```bash
{{PYTHON}} $CUT/silence_cut.py build cuts.json --out edit.mp4 --hflip --crf 14 \      # drop --hflip for other speakers
  --vf "hqdn3d=1.5:1.5:4:4,eq=contrast=1.04:saturation=1.03,unsharp=5:5:0.4:5:5:0"
{{PYTHON}} $CUT/natural_voice.py cuts.json edit_voice.wav          # RAW clip audio, 15–20 ms fades only
ffmpeg -v error -y -i edit_voice.wav -ac 1 -ar 16000 cut16.wav && {{WHISPER_CMD}} … -f cut16.wav -osrt -of cutcheck
```
Read the whole `cutcheck.srt`: no clipped first/last syllables, no leftover repeats (if whisper shows a doubled
phrase, confirm with `tx.py cut16.wav a-b` — it sometimes hallucinates repeats).
Never run `voice.py`, loudnorm, EQ, isolation, DeepFilter, room tone or reverb on the deliverable voice.

## 4 · Look-downs → cut
```bash
{{PYTHON}} $CUT/gaze.py edit.mp4 gaze.json --ref 0-6          # ref = his hook, eyes into the lens
{{PYTHON}} $CUT/facecmp.py edit.mp4 ld/q_00.jpg 0.5,1.5,<every 0.25 s of a range>   # READ the sheets
{{PYTHON}} $CUT/trim_lookdowns.py cuts.json gaze.json          # plan: quiet head/tail trims only
{{PYTHON}} $CUT/trim_lookdowns.py cuts.json gaze.json --apply  # then rebuild step 3 + run gaze.py again
```
- `gaze.json.down` = look-down runs (padded), `good` = windows ≥ 2.5 s where the face may show. The metric only
  proposes: lowered lids while leaning in count as down; a single blink does not. Check every edge on the sheets.
- `trim_lookdowns.py` removes look-down time only where the audio is below −45 dB (no word lost).
- What is left in `down` after trimming = he looks down **while speaking** → goes into `face.ts`:
  the full-face opening must end before the first one (`INTRO_END`), every later one becomes a `HIDE` window
  (the corner box slides out 0.4 s before and returns 0.4 s after). If he asks to remove such a window
  completely, delete it from `cuts.json` at the nearest pauses and tell him the words that went with it.
- Report honestly: share of the reel his face is visible.

## 5 · Reframe for the reel
```bash
{{PYTHON}} $CUT/reframe.py edit.mp4 cuts.json aroll.mp4 --crop-w 1340 --size 1340x1080 --audio edit_voice.wav --crf 10
```
Face-tracked 1340×1080 (full source height, head never cut) → `import_face.sh` copies it as `public/face.mp4`
(muted) and `edit_voice.wav` as `public/voice.wav`. 9:16 portrait source: `--crop-w` = source width.

## Only the cut, no system video?
Deliver `edit.mp4` (mirrored, cut, raw voice) as it is. If he wants it vertical: `reframe.py` with
`--crop-w 608 --size 1080x1920` is too tight on a landscape source — offer the FULL frame (1080×870 on a plain
background) instead and ask before choosing.
