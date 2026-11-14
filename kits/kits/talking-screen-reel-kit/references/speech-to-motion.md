# Speech → screen → motion (the motion must FIT what is said)

The speaker leads; the screen illustrates exactly the thing he names, when he names it. Never animate something he
does not talk about, never zoom on a random area, never leave the screen on an unrelated moment.

## 1 · Understand the screen first
`index_screen.py` → `refs/screen/index.json` (states + every OCR word with its box) and `sheet_*.jpg`. Read ALL the
sheets and write `refs/screen-notes.md`: one line per state — what screen it is (page / modal / step), what the
user does there (click X, types Y, a result appears), the important regions (with their OCR text). OCR misses
icons, charts and images — describe those from the sheets yourself and measure their boxes on the frame.

## 2 · Understand the speech
`refs/words.txt` (his cut voice) → sentences. For each sentence decide: WHAT on screen it is about (a page, a button,
a field, a number, a result, a comparison, nothing in particular) and WHICH word triggers it (`at`).

## 3 · Match (match_beats.py proposes, you decide)
| He says … | Screen moment | Motion (action) |
|---|---|---|
| names a button / menu / tab ("press Save", "from the menu pick...", "click here") | the frame BEFORE the click, box = the button | `click`: framed on it, pointer glides in, ripple on the verb/name word, then the recording plays the result |
| what to write ("type the question", "enter the e-mail") | the field while it is empty or being typed | `type`: ring on the field + caret, recording plays the typing from `at` |
| points at a thing ("you will find here...", "this part", "notice...") | the frame where it is visible | `highlight`: zoom + spotlight ring, held still |
| a number / total / percentage | the frame with the number | `number`: zoom + gold callout with the number as he says it |
| a sequence ("first... second...", "step") | one moment per step | `steps`: numbered chip (1 2 3, in the reel's numerals) + the step's region |
| upload / export / download / delete | the action button, then the result | `upload` / `export` / `delete`: like click, label names the result |
| scroll / "further down you will find" | the scrolled position | `scroll`: plays the scroll from `at` |
| before vs after, two options ("instead of...", "the difference") | wide frame showing both | `compare`: wide shot, label carries the contrast |
| general talk, opinion, story, the "why" | the screen that best represents the topic (often the home / result screen) | `general`: wide shot, slow, NO zoom — or keep the previous framing |
| "here" / "this" right after a named thing | same region | keep the previous beat's framing (no new move) |

Rules:
- One focus per sentence. A beat lasts the whole sentence; the camera move starts ~0.35 s before the trigger word.
- Order follows the recording when the speech follows it; when he jumps back ("as we said at the start"), go back.
- `label` = his own key words (2–5 words, his language/dialect; product terms in their on-screen spelling), never a
  sentence of your own. Callouts are short; no subtitles.
- Box = the smallest region that shows the thing + its label (union of OCR boxes or measured). Zoom stays
  readable: on-screen text ≥ 26 px; very small boxes are capped at ~3.2× the fit scale.
- LOW-confidence beats: open the frames around the candidate time and decide yourself. If the screen never shows
  what he talks about, use `general` on the closest screen and tell the user in the reply.
- The full-face opening (0 → INTRO_END) has NO screen. The first beat starts at INTRO_END.

## 4 · Check
`node scripts/stills.mjs Reel <t0+0.4 of every beat> <every at+0.3> --safe` — on each still the ring must sit on the
thing he says at that moment. Then watch the render with sound once (sync, no beat missing).
