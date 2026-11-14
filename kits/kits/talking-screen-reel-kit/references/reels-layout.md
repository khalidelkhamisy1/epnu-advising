# Reels layout (1080×1920)

## His face
- Opening (0 → INTRO_END): FULL frame 1080×870 at y 525, plain hard edge, nothing on it; dark world around it.
- Corner box (after INTRO_END): top-left 280×350 at (60, 280), radius 28, neon→cyan border + glow. The section chip
  is right-aligned at the top (keep its title short so it ends left of x ≈ 380), the callout is bottom-centre,
  the camera focus line moves down to `FACE.focusY` = 940 so the zoomed widget sits under the box.
- Look-down while speaking → the box slides out to the left (HIDE window) and back; never a cut-to-black.
- Kinetic headlines only in system scenes and never over the box (start them at y ≥ 660 or put them right of it).

```
y 0 ──────────────────────────────  ▒ top UI (account name, close) — background only
y 260 ┌──────── SAFE BOX ─────────┐  section chip sits at y≈270
      │ x 60 … 1020               │
      │   camera focus  y = 860   │  ← the zoomed UI region is centred here
      │                     ▒ x>940│  ← right action column from y 1000 (like/comment/share)
y 1360│   callout pill            │
y 1480└───────────────────────────┘
      ▒ caption, audio line, CTA bar — background only
y 1920
```

## Putting a desktop UI in a vertical frame
- Keep the real desktop UI (1600×900 browser) — do NOT redesign it as mobile. The `Camera` shows a
  region of it: scale 1.3–1.8 so the focused widget fills ~900 px of width; pan between widgets.
- Plan each beat as a *crop*: one card / one modal / one table region at a time. Wide shots (scale ≈ 1)
  only for page changes and the entrance, and keep them short.
- Cursor scale: pass `scale={1 / cameraScale}`-ish (0.7–0.9) so the pointer stays a normal size.
- Modals: centre them on the focus point; for tall modals pan down the fields as they are filled.
- Overlays outside the window (PDF sheet, Excel badge, kinetic text) go inside the safe box, above or
  below the window, not to its side (no horizontal room in 9:16).
- Kinetic type: 90–110 px, max 2–3 lines, centred in the safe box.
- Section chip: top of safe box; Callout: `SAFE.bottom - 120`.

## Review
`node scripts/stills.mjs Reel <times…> --safe` → anything important touching red hatch = fix.
Final render never has the overlay (`render_hq.sh` passes `showSafe:false`).
