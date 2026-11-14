# START HERE - Talking Screen Reel Install and Run Protocol (for the AI)

You turn a talking take + a screen recording into one explainer reel. Read `REEL-METHOD.md` now; read
`references/`, `kit/` and `templates/` only when a phase needs them.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions into one message, your recommendation first.
- Create nothing before Phase 3 approval. Install nothing (Node packages, Python packages, Whisper model, OCR
  language pack) without naming it, its size, and getting a yes.
- If the project has a harness (rules file, guard, gate, junk-file hook), plug into it; do not duplicate it.
  Large media (takes, recordings, renders, `node_modules`) stays out of version control.

## Phase 1 - Interview (skip what the project already answers, and say so)
1. **Project:** short slug for the skill and jobs (`{{PROJECT_SLUG}}`), where jobs live (`{{JOBS_DIR}}`), where
   this kit stays installed (`{{KIT_DIR}}`).
2. **Speech:** the language and dialect the speaker uses (`{{SPEECH_LANG}}`); its numerals on screen (Latin or
   native); a prefix article to strip when matching (Arabic: the definite article; English: none).
3. **Speaker:** is the speaker the owner recording selfie-style, i.e. mirror the takes (`{{MIRROR_SPEAKER}}`)?
4. **Words:** the product's spoken <-> on-screen names (`{{PRODUCT_TERMS}}`) and the verbs the speaker uses for
   click / type / point / export / delete / compare / steps / numbers (`{{TRIGGER_WORDS}}`). Offer to draft them
   from a sample transcript.
5. **Claims:** where approved facts live (`{{CLAIMS_SOURCE}}`: a notes folder, a price sheet, a brief) - every
   number or promise on screen must trace to it (REEL-METHOD rule 11); each job copies the ones it uses into
   `refs/claims.txt` as `claim | source`. Words that must never reach a public video (internal codes, draft
   markers, private labels: `{{BLOCKED_TERMS}}`) go into `{{JOBS_DIR}}/blocked.txt`, copied to every job's `refs/`.
6. **Audience:** country/locale for invented names and amounts in Mode B (`{{AUDIENCE_LOCALE}}`).
7. **Tools:** check what exists before asking - `node -v`, `ffmpeg -version`, the Python to use (`{{PYTHON}}`), the
   Whisper command with word timestamps (`{{WHISPER_CMD}}`) and model (`{{WHISPER_MODEL}}`), the OCR engine that
   reads `{{SPEECH_LANG}}` on this OS (`{{OCR_ENGINE}}`; `kit/scripts/screen/ocr.swift` is macOS-only - on another OS
   name the replacement and say it must be built in Phase 3).
8. **Licence:** team size using Remotion (free for individuals and teams up to 3; larger teams need its company licence).
9. **Code film** (`CODE-FILM-METHOD.md`, for films with no talking take): the Chrome or headless shell path
   (`{{CHROME_PATH}}`), a folder for motion libraries (`{{MOTION_LIBS_DIR}}`), and brand colours as hexes (`{{BRAND_COLORS}}`).
   Commercial work: check each library in `references/libraries.md` against its licence before installing.

## Phase 2 - Design (in chat, compact)
- Tool table: each need -> what is installed -> what must be installed (size) or ported.
- The lexicon draft (stop words, terms, verb roots) in `{{SPEECH_LANG}}`.
- Where the skill, jobs, claims list and renders go; what is ignored by version control.
- Team and models: orchestrator only (REEL-METHOD "Roles"); a read-only reviewer only if the user asks.
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Install what was approved; show versions.
- If the OCR engine is not `ocr.swift`, write the replacement next to it with the same output (one JSON per
  frame: text + box in source pixels) and a `--selftest`; point `index_screen.py` at it.
- Write `templates/lexicon.json` filled for `{{SPEECH_LANG}}` to `{{JOBS_DIR}}/lexicon.json`; every job copies it
  to `refs/lexicon.json`.
- Install `templates/SKILL.md` as the project skill `{{PROJECT_SLUG}}-reel` (fill every `{{...}}`), pointing at this
  kit's `REEL-METHOD.md` and `kit/`.
- The scripts read `WHISPER_CMD`, `WHISPER_MODEL`, `WHISPER_LANG` from the environment: set them (or a small
  env file the skill loads) to `{{WHISPER_CMD}}`, `{{WHISPER_MODEL}}` and the code of `{{SPEECH_LANG}}`.
  In `references/talking-cut.md`, fill `{{PYTHON}}`, `{{WHISPER_CMD}}`, `{{WHISPER_MODEL}}` in the project copy only.
- Write the environment (REEL-METHOD "Needs": `PYTHONUTF8=1`, `WHISPER_*`, `OCR_LANGS`, `PYTHON`) into one env file
  the skill loads before every command.
- Code film: add `CHROME={{CHROME_PATH}}` and `MOTION_LIBS={{MOTION_LIBS_DIR}}` to the env file; install only the approved
  libraries there with exact versions; run `--selftest` on `kit/film/render.mjs`, `film_check.py`, `probe.py`, `synth.py`.
- Run `{{PYTHON}} kit/scripts/selftest.py` with that environment (all checks ok, show the output), and
  `npx tsc --noEmit` in a fresh `new_project.sh` copy.
Stop and report what passed.

## Phase 4 - Pilot (one real reel)
1. Copy `templates/reel-job.md` to `{{JOBS_DIR}}/<job>/JOB.md`; fill intake (takes, recordings, CTA, approved claims).
2. Run the REEL-METHOD workflow 0-6. Show the beat plan before building; show the stills before the final render.
3. Deliver the MP4 + the review report in `JOB.md`. Owner decisions go into `JOB.md`.
4. Lessons: if the project keeps a lesson log, add one generic line per new failure; a repeated failure becomes a check.

A code film pilot follows `CODE-FILM-METHOD.md` workflow 0-4 instead: a short clip, one planted colour and one planted
sound defect, both caught, before the first real film.
