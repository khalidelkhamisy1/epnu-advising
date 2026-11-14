/**
 * THE SPEAKER'S FACE (the talking-head take) — replaces a synthetic voice-over.
 *
 * public/face.mp4  = his cut + mirrored + face-tracked take (scripts/cut → reframe.py, 1340×1080, no graphics)
 * public/voice.wav = the SAME cut's raw voice (natural_voice.py) — untouched: no EQ, no loudnorm, no isolation,
 *                    no room tone. It is the timing source: refs/words.txt comes from it.
 * scripts/import_face.sh writes INTRO_END/DURATION defaults; set the rest by hand from refs/gaze.json + facecmp sheets.
 * All times are absolute seconds of the cut (= of the final reel).
 */
import { Move } from "../lib";

/** Seconds of the whole reel = voice length + ~1 s hold. */
export const DURATION = 14;

/** End of the full-face opening scene: right after his hook line, and BEFORE his first spoken look-down. */
export const INTRO_END = 4.9;

/** Optional: grow back to full face for a last line said into the lens (eyes checked) — null = stay in the corner. */
export const OUTRO_FULL_AT: number | null = null;

/** Look-downs WHILE he speaks, after INTRO_END (from refs/gaze.json "down", each verified on facecmp sheets).
 *  The corner box slides out for each window and comes back; the voice keeps running. Silent look-downs are
 *  already cut out of the take by scripts/cut/trim_lookdowns.py. */
export const HIDE: [number, number][] = [];

export const FACE = {
  /** Opening scene: the approved talking-head FULL frame (plain hard edge, no feather, no text on it). */
  full: { x: 0, y: 525, w: 1080, h: 870 },
  /** Corner box during the system explanation — top-left, inside the reels safe box, clear of the section chip
   *  (top-right) and the callout (bottom-centre). Never put it at x > 940 below y 1000 (like/comment column). */
  pip: { x: 60, y: 280, w: 280, h: 350 },
  radius: 28,
  border: 5,
  /** Vertical framing of the face inside the box (object-position y %). */
  objY: 38,
  /** Camera focus (y) for the UI while the corner box is on screen — pushes the zoomed UI below the box. */
  focusY: 940,
};

/** p = 0 full face, 1 corner box. */
export const FACE_MOVES: Move[] = [
  { at: 0, p: 0 },
  { at: INTRO_END, dur: 0.8, p: 1 },
  ...(OUTRO_FULL_AT !== null ? [{ at: OUTRO_FULL_AT, dur: 0.8, p: 0 }] : []),
];
