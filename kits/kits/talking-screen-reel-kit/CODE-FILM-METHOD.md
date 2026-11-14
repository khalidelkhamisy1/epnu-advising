# Code Film Method - a film drawn entirely by code, checked frame by frame

Use this when no talking take exists: every frame and every sound comes from code. The first export proves the code
runs; only evidence proves the film is right. So each decision has an owner, each stage leaves a file to inspect, and
the render, a reference or a measurement is the judge, never the model that wrote the code.

Job folder: `film.json` (size, fps, duration, seed, loudness, events), `index.html`, `src/scene.js`, `ref/`
(approved assets), `refs/` (`claims.txt`, `blocked.txt`), `brief.md`, `reviews/`, `out/`. Copy from `kit/film/template/`.

## Rules (each with its *Why:*)
1. **Director: one sentence first.** What must the viewer remember? Then one testable check that follows from it.
   *Why:* an empty brief gets filled with default glow, particles and floating type.
2. **Product truth is supplied, never invented.** Exact copy, logos, names and interface parts are files in `ref/`,
   named in the brief. A missing asset is reported before production.
   *Why:* a convincing fake interface is still fake, and a wrong handle is invisible until compared with its source.
3. **A reference becomes rules.** Write it as palette hexes, proportions, roles and timing, and state what may not be
   copied from it. A reference teaches a method, not a plot.
   *Why:* "like this" copies the most visible surface and misses the structure.
4. **States first, effects second.** Write dated states, then the moves that connect them. Time lives in frames. One
   hero move per shot, secondary motion lags it, ambient motion stays quiet. Compute each beat from time and round
   once (`beatFrame`); never add rounded frame counts.
   *Why:* adding rounded frames drifts off the music within a few bars.
5. **`renderAt(t)` is pure.** A frame depends on `t` alone: seeded randomness only (`mulberry32`), closed-form motion,
   paused timelines, state recomputed each frame, no wall clock, timers or CSS animation, no canvas state left behind.
   `?t=` freezes a frame; `window.__ready` waits for fonts and assets. Frames run 0 to N-1, never N.
   `film_check.py` lints this; `render.mjs purity` proves it by comparing the same frame fresh, after other frames and
   after a reload.
   *Why:* without it you cannot jump to a frame, re-render a section, or trust two renders to match.
6. **Evidence is labelled.** Every finding is *observed* (in a named frame or measured), *inferred* (points to a cause,
   no frame proves it) or *unknown*. A judgment by eye is called a judgment.
   *Why:* an agent writes confident explanations faster than it reaches certainty.
7. **Cheap evidence first, smaller questions each round.** One round = `stills` at every beat plus a contact sheet, then
   `seam` around every transition, then only the frames a fix touched. The MP4 comes last.
   *Why:* a full render is an expensive way to find one clipped title, and a bad in-between frame hides between two
   good key poses.
8. **Measure what can be measured.** Colours go through `probe.py` against a hex; a feeling becomes a frame and a
   number before it becomes a change ("too slow" = shorten the hold by one beat).
   *Why:* "more saturated" has no finish line; a hex has one.
9. **Sound lives on the picture's clock.** Sound events sit in `film.json` and land on the frame of their picture, never
   before it. Sync and loudness are measured in the decoded MP4 (`film_check.py --mp4`). Watch it muted too.
   *Why:* encoders add padding, and the feed autoplays silent.
10. **Check the checker.** Each check has a planted defect that it must catch (`--selftest`), and a job plants one
    before trusting its review: shift a colour, push a hit late, leave a placeholder in.
    *Why:* a green check is evidence about the check only. A review that catches nothing planted is a ritual.
11. **Smallest fix, on evidence.** Ask for the three largest defects: frame, visible evidence, label, likely cause,
    smallest change. Patch those lines, re-render those frames. A structural change is a small script that asserts its
    target appears exactly once.
    *Why:* regenerating a section reintroduces fixed defects; a patch that fails loudly beats one that edits the wrong place.
12. **Reel rules still bind.** REEL-METHOD rules 9 (safe zones), 10 (private data), 11 (claims) and 12 (no "done" without
    looking) apply. `film_check.py` runs the same claims and blocked-word check on `src/`.
    *Why:* a beautiful film with a wrong fact does more damage than no film.

## Workflow
**0 - Brief:** copy `templates/film-brief.md` to `<job>/brief.md`. Show it back and stop for a yes.
**1 - Build:** copy `kit/film/template/`, fill `film.json` and `src/scene.js`. Library choice: `references/libraries.md`.
```bash
python kit/film/film_check.py <job>
node kit/film/render.mjs purity <job> <t1> <t2> <t3>
```
**2 - Review rounds:** one file per round in `<job>/reviews/`, from `templates/film-review.md`, with the owner's words verbatim.
```bash
node kit/film/render.mjs stills <job> r1 <every beat>      # read out/r1/sheet.jpg
node kit/film/render.mjs seam <job> r2 <every transition>  # three frames around each
python kit/film/probe.py <job>/out/r1/<frame>.png --box x,y,w,h --target RRGGBB
```
**3 - Render:** after the owner approves the stills.
```bash
python kit/film/synth.py <job> <job>/out/<name>.wav
node kit/film/render.mjs video <job> <name>
node kit/film/render.mjs mux <job> <name> <job>/out/<name>.wav
python kit/film/film_check.py <job> --mp4 out/<name>.mp4
```
**4 - Deliver:** final film, silent cut, poster frame, sheets, source, and the list of what still needs a human eye.
Probe a frame taken from the MP4, not only a still: check the file that ships.

## Failure lessons (generic)
- `loudness` in `film.json` is a target the audio must be able to reach: a clip of two short hits stops at the
  true-peak ceiling about 4 LU short of a music-bed target. Set it from what the mix holds.
- A one-pass loudness filter fell far short on sparse hits: measure, then apply one fixed gain.
- A failed check exit can hide a wrong path: read the message before calling a defect caught.
- Canvas state set at the end of a frame leaks into the next: set it at the start.
- A library's newest version can fall outside a sibling's peer range: pin both, never force the install.

## Needs
Node 22+, ffmpeg, a Chrome or headless shell (`CHROME` = `{{CHROME_PATH}}`), and for the libraries a folder with
`node_modules` (`MOTION_LIBS` = `{{MOTION_LIBS_DIR}}`, served at `/libs/`). Python stdlib only.
Every script has `--selftest`. Colours for probes come from `{{BRAND_COLORS}}`.
