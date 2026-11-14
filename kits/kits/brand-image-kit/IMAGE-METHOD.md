# Image Method - AI generates pixels, code adds the brand

One orchestrator (the main AI session) owns the plan, prompts, composition, QC and fixes. The image
generator is a tool with one job: produce raw pictures. Every word, logo and brand color on the final
design is added by `scripts/compose.py`.

## Roles
| Role | Does | Never does |
|---|---|---|
| Orchestrator (main session) | reference audit, prompts, `brand.json`, compose, QC, fixes, report | asks the generator for text, layout or advice |
| Image generator | generates the requested images, saves them with the exact filenames, stops | writes files other than its images, adds text or logos, suggests changes |
| Owner | answers the interview, runs the generator if it lives in another tool, approves the final | - |

No sub-agents by default. *Why:* one designer and one generator; a third party only adds hand-off loss.

## Rules
1. **Audit the reference set before writing a prompt.** Record size, title treatment (font weight, case,
   fill, outline, shadow), logo position and version, photo or illustration, where the empty text area sits.
   *Why:* a new design joins a family; guessing the family produces an orphan.
2. **The generator never draws text, letters, numbers, logos or brand marks.** Every prompt repeats this,
   and names the third-party marks that are likely to sneak in (`{{FORBIDDEN_MARKS}}`).
   *Why:* generators misspell words and invent logos; code spells exactly and uses the real logo file.
3. **The real brand logo file is pasted, never redrawn.** Light version on dark areas, dark on light.
   *Why:* a redrawn or generated logo is a different logo.
4. **Added elements use brand colors only** (`{{ACCENT_COLOR}}`, `{{BASE_COLOR}}`, black, white).
   *Why:* the photo can be anything; the brand layer must be constant.
5. **Ask for an empty, calm area for the title** (which side, how much of the frame).
   *Why:* text over a busy subject fails at small sizes.
6. **One paste-ready generator prompt**, ending with "generate, save with the exact filename, stop, reply done".
   Filenames and save folder are in the prompt. *Why:* the owner copies once; the script finds the files.
7. **Check the layout with `--demo` before the generator delivers.** *Why:* layout bugs (clipped frame,
   overflowing title) are found with placeholders at zero generation cost.
8. **The generator never hits an exact hex.** `compose.py` replaces the icon's flat background with the
   brand base color (sampled from a corner, soft tolerance). *Why:* an off-by-a-few gray shows as a visible box.
9. **Fix in the script first; regenerate last.** Crop focus, scale, color key, position are script
   parameters. Regenerate only when the raw image breaks rule 2 or the subject is wrong; max 2 rounds per
   image, then show the owner. *Why:* a script fix is exact and free; a regeneration is a new roll of the dice.
10. **Badge and title form one lockup that mirrors the brand logo's own structure** (for a landscape
    logo: mark | divider | name), not a badge stacked loosely under the title.
    *Why:* a loose badge reads as a sticker; a lockup reads as designed and tied to the brand.
11. **Keep the lockup out of the subject's box** (`text_safe_right`). *Why:* overlap kills both.
12. **The script names the final files** (`<slug>_final-design_<w>x<h>.png`). No manual renames.
    *Why:* a re-run must reproduce the deliverable exactly.
13. **Look at every output before reporting it**, at the smallest size it will be used.
    *Why:* "it ran" is not "it reads".
14. **Owner decisions go into the project's `PLAN.md`** (name spelling, font, layout choices).
    *Why:* the next re-run or the next course must not re-ask.
15. **Specify the look in values, not adjectives.** Briefs name hex colors, font, corner radius and spacing;
    when the look is still open, show 3-4 distinct directions (`--demo` thumbnails) and let the owner pick
    before building. *Why:* "make it less generic" only swaps one generic look for another; values and a
    chosen direction converge in one round.

## Failure lessons (generic)
- A generated background often comes smaller than asked; fine if the final size is smaller, otherwise upscale and say so.
- Text inside generated screens or signs must be unreadable shapes, or it will be read as real text.
- An icon scaled to fill a rotated frame clips at the corners: shrink it inside the frame (about 0.9).
- On Windows, an output file open in an editor preview is locked (Errno 22): the script saves with retries.
- Prose containing `>` or `->` must never reach a shell, including code comments that a hook may echo:
  it creates empty junk files.
- Config files written by Windows shells may start with a BOM: read JSON as `utf-8-sig`.
- Font: use what is installed and closest to the reference set; installing a font needs the owner's yes.

## Plugs into
- `harness-kit`: junk-file and guard hooks apply to this kit's commands.
- `agent-pipeline-kit`: same "fix locally, max rounds, then stop for the owner" rule.
- `cost-control-kit`: no installs (font, Pillow) without naming them and getting a yes.
