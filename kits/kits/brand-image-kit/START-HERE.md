# START HERE - Brand Image Install and Run Protocol (for the AI)

You make on-brand designs where an image generator only generates. Read `IMAGE-METHOD.md` now; read
`templates/` and `scripts/` only in Phase 3.

## Hard rules for this protocol
- Four phases, in order. Each ends by stopping and waiting for the user.
- Talk to the user in their language; batch open questions into one message, your recommendation first.
- Create nothing before Phase 3 approval. Install nothing (Pillow, fonts) without naming it and getting a yes.
- The generator gets only the prompt from `templates/GENERATOR-PROMPT.md`. You own everything else.
- If the project has a harness (rules file, guard, junk-file hook), plug into it; do not duplicate it.

## Phase 1 - Interview (skip what the project already answers, and say so)
1. **Project:** what is being designed (`{{PROJECT_NAME}}`), short file slug (`{{SLUG}}`), title text and
   line breaks (`{{TITLE_LINES}}`, lines split by `|`).
2. **Family:** where are past designs (`{{REFERENCE_DIR}}`)? Look at them now and report the audit
   (IMAGE-METHOD rule 1).
3. **Brand:** logo file for dark backgrounds (`{{BRAND_LOGO_FILE}}`), accent color (`{{ACCENT_COLOR}}`),
   base color (`{{BASE_COLOR}}`). Read them from the brand's own files (an SVG's fills) before asking.
4. **Font:** which installed font is closest to the reference titles (`{{TITLE_FONT}}`)? Recommend one.
5. **Generator:** which tool generates (`{{IMAGE_GENERATOR}}`), and who runs it (you, or the owner by pasting)?
6. **Marks to forbid:** which third-party logos are likely to sneak into this subject (`{{FORBIDDEN_MARKS}}`)?

## Phase 2 - Design (in chat, compact)
- Reference audit table; the layout (where the lockup, subject and logo sit); the badge frame
  (`frame_angle`: 45 for a diamond mark, 0 for a square one) chosen to echo the brand mark.
- The two image briefs: background scene (`{{SCENE}}`) and icon (`{{ICON}}`).
- Team and models: orchestrator + generator, no sub-agents (IMAGE-METHOD "Roles").
Stop. Build only after an explicit yes.

## Phase 3 - Build
- Make the project folder `{{PROJECT_DIR}}` with `gen/` and `out/`. Copy `templates/PLAN.md` and
  `templates/brand.json` into it and fill every `{{...}}`; set `cover_size`/`small_size` from the audit.
- `python scripts/compose.py --selftest` (show the output), then `python scripts/compose.py --dir {{PROJECT_DIR}} --demo`
  and look at the demo outputs: fix clipping or overflow in `brand.json` now.
- Fill `templates/GENERATOR-PROMPT.md` into `{{PROJECT_DIR}}/GENERATOR-PROMPT.md` and give the user the block, ready to paste.
Stop until the user says the generator is done.

## Phase 4 - Compose, QC, fix
1. Check both raw images are in `gen/` with the exact names; look at them. Rule 2 broken -> regenerate (max 2 rounds).
2. `python scripts/compose.py --dir {{PROJECT_DIR}}`; look at every output at its smallest size.
3. Fix with parameters first (`--focus`, `text_safe_right`, frame, colors). Log each round in PLAN.md.
4. Report: files, what you fixed and why, decisions still open. Owner decisions go into PLAN.md.
5. Lessons: if the project keeps a lesson log, add one generic line per new failure.
