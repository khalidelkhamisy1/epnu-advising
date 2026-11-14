# Talking Screen Reel Kit

Turns a video of a person talking + a screen recording into one vertical explainer reel (1080x1920): the take is
only cut (voice untouched), the screen is read with OCR, and every sentence drives the motion on the exact screen
region it names. Rendered with Remotion; reviewed on stills before delivery. Second mode: a film drawn entirely by
code, on a seekable `renderAt(t)` renderer, reviewed on measured frames.

1. Unzip this folder into your project root (keep the name `talking-screen-reel-kit`).
2. Have ready: one talking take, one screen recording, the speech language, a list of claims allowed on screen.
3. Open Claude Code in the project and say: `Read talking-screen-reel-kit/START-HERE.md and follow it.`
4. It interviews you, shows the setup, and installs or builds nothing until you approve.
5. Needs Node 22+, ffmpeg, a Whisper CLI, Python with opencv/mediapipe, an OCR engine (asked before installing).
   Works best with `harness-kit` (gate + guard) and `brand-image-kit` (brand colours, logo).

| File | For |
|---|---|
| `START-HERE.md` | the AI: install and run protocol |
| `REEL-METHOD.md` | everyone: roles, 12 rules with *Why:*, workflow, failure lessons |
| `CODE-FILM-METHOD.md` | everyone: 12 rules and workflow for a code-drawn film |
| `references/` | cut, speech-to-motion, layout, build notes, Mode B (UI rebuild, data scrub, motion recipes), motion libraries |
| `kit/` | the Remotion project + scripts copied into every job; `kit/film/` = renderer, checks, film template |
| `templates/` | project skill, speech lexicon, per-job plan + review report, film brief + review round |
