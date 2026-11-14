# UI fidelity — "it must be the same UI"

The viewer must recognise the real product the day they log in. Rebuild, don't reinterpret.

## What to copy exactly (from the recordings)
| Area | Copy |
|---|---|
| Frame | desktop vs mobile, sidebar side (RTL → right), sidebar width, top bar height, page padding |
| Brand block | logo position/size, wordmark placement (the *brand name* may change — the placement doesn't) |
| Navigation | every item, **same order, same label text, same icon** (pick the closest lucide icon), active-item style (soft fill + primary text? left/right bar?) |
| Page header | title text, icon next to it, primary/secondary buttons and their labels + icons, button order |
| Tabs | names and order (e.g. Overview · Stages · Extra tasks · ...), underline style |
| Filters | chip labels (All / Active / Completed ...), search placeholder, date pickers, select placeholders |
| Cards | layout inside (label, value, icon tile, badge), number format (`120,000 USD`, currency side) |
| Tables | column headers and order, row height, status badge colours, action icons |
| Modals | title, field labels in order, field types (select vs input vs segmented), checkboxes, buttons |
| Empty states | icon + message text |
| Colours | sample with `scripts/color_at.sh` (background, card, border, primary, success, danger, warning, text, sub-text) |
| Type | font family (identify from glyph shapes — Cairo / Tajawal / IBM Plex Sans Arabic / Almarai / Inter), weights, sizes ratio |
| Shape | corner radius, border width, shadow softness |
| Language | Arabic labels + Latin numbers if the product does so; mixed English column headers if the product has them |

## What you may change
- **Data** (always — see data-scrub.md).
- **Brand name** if it contains a person's name (user decides).
- Scale: UI may be rendered ~10–20 % larger than real so it is readable in a reel; keep proportions.
- Showing features the recording did not open (e.g. a modal) is allowed when the feature text describes it —
  build it in the same design language and label it from the feature text.

## Process
1. `extract_frames.sh` → read every contact sheet; open full frames (`refs/frames/rN_XXX.jpg`) for detail.
2. Write `refs/ui-spec.md` screen by screen (labels verbatim, colours as hex).
3. Build the page with **absolute positioning** (known coordinates → exact cursor targets).
4. Render a still of the page at camera scale 1 and run `scripts/compare.sh real.jpg ours.png out.jpg`.
   Fix until a stranger would say it's a screenshot of the same app with other data.
5. Keep a "screens covered" checklist against the feature text so no feature is missing.
