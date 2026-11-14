---
name: {{PROJECT_SLUG}}-reel
description: Turn a video of a person talking + a screen recording into one vertical explainer reel (1080x1920) where the motion explains the screen exactly as the speaker talks about it. Use when the user sends a talking take + a screen recording and asks for an explainer, tutorial or promo reel from them.
---
<!-- TEMPLATE: installed by talking-screen-reel-kit START-HERE Phase 3; fill every {{...}}. -->

# {{PROJECT_SLUG}} reel

Follow `{{KIT_DIR}}/REEL-METHOD.md` exactly (rules 1-16, workflow 0-6). Project settings:

| Setting | Value |
|---|---|
| Jobs folder | `{{JOBS_DIR}}/<job>/` (`cut/`, `reel/`, `JOB.md` from `{{KIT_DIR}}/templates/reel-job.md`) |
| Speech language | {{SPEECH_LANG}} - lexicon `{{JOBS_DIR}}/lexicon.json` -> copy to `refs/lexicon.json` |
| Mirror the takes | {{MIRROR_SPEAKER}} |
| Approved claims | {{CLAIMS_SOURCE}} |
| Python / Whisper / model | `{{PYTHON}}` / `{{WHISPER_CMD}}` / `{{WHISPER_MODEL}}` |
| OCR engine | {{OCR_ENGINE}} |
| Mode B locale | {{AUDIENCE_LOCALE}} |

Never call a reel done before the stills are inspected and the review report in `JOB.md` is filled.
