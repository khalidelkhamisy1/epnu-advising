# Motion recipes — feature type → motion (any software)

Tag every feature of the product (`refs/features.md`) with one recipe below. The recipe says what the
camera, cursor and UI do while the VO names that feature. Times: **W** = time of the word that names the
feature (from `refs/words.txt`). Build each recipe from the `kit/src` components (Camera, Cursor, AppShell, ui, Text).

| # | Feature type (any domain) | Motion |
|---|---|---|
| R1 | **Login / entry** | window tilts in (rotateX 18→0, scale .72→1), e-mail typed, password dots, cursor clicks "Sign in", page loads |
| R2 | **Dashboard / KPIs** | cards stagger in; camera pans card to card; each number counts up from 0 at its W with a coloured ring; a chart line draws; "Live" pulse |
| R3 | **Filter / date range / search** | cursor → control, click, dropdown fades in, option highlighted + click, numbers re-count to filtered values |
| R4 | **List of records with tags/roles** (contacts, patients, products, students, units…) | grid staggers in; at each role word its tag drops in (overshoot) with a glow on that card; all tags pulse together on "each one has a tag" |
| R5 | **Record profile / detail panel** | click a card → side panel slides in over a dim; sections appear at their words (related items, balance with count-up); primary action button (call/message/book) pulses + ripple |
| R6 | **Create form / modal** (new project / order / appointment / invoice) | click primary button → modal scales in with dim; camera frames it; each field fills at its word (typing for text, value pops for selects, count-up for amounts, segmented option highlights); save pressed → modal out → toast ✓ → new card flies into the list with glow, others shift |
| R7 | **Stages / pipeline / timeline** (phases, order states, treatment plan, course units) | horizontal rail draws; each stage node pops at its word with its card (dates, progress bar fills, cost); the active node breathes |
| R8 | **Checklist / checkpoints / line items with direction** | rows slide in; at "in" the green row lights, at "out" the red row lights |
| R9 | **Tasks / tickets with owner + status** | table rows stagger; owner cell glows at "owner"; status badge cycles new → in progress → done ✓ at "status"; cost cell glows |
| R10 | **Money in/out / payment entry** | modal: income/expense toggle glows at each word; amount counts; selects fill; payment-method chips light one by one at their words |
| R11 | **Installments / schedule / recurring** | switch flips on; the amount splits into N rows that drop in with dates; statuses pop (paid ✓ / due / upcoming) |
| R12 | **Ledger / statement / report table** | rows fly in from scattered positions and "gather" into the table; totals count up |
| R13 | **Print / PDF / export document** | button press → an A4 sheet slides out of the window and tilts in the free space (logo, title, table rows appearing, totals, red «PDF» stamp) |
| R14 | **Excel / CSV download** | file badge drops with a bounce + "Downloaded" label |
| R15 | **File upload / attachments** | dropzone; cursor drags a ghost file card from outside the window, zone glows, drop → card pops into the grid with ✓ |
| R16 | **Notifications / reminders / alerts** | bell shakes, dropdown opens, alerts stack in colour-coded (red overdue / amber soon / blue info) at their words |
| R17 | **Audit log / history** | rows stream in from the top; columns "who / did what / when" highlight at those words |
| R18 | **Delete → trash/archive → restore** | trash click → item shrinks, rotates, flies to the archive nav item (nav glows) → archive page → "Restore" click → item flies back → toast |
| R19 | **Settings / lists / categories** | two cards; highlight each list at its word; drag an item by its handle to the top, others shift |
| R20 | **Language / theme switch** | click switch → whole window squashes scaleX 1→0, swaps RTL⇄LTR (or light⇄dark), expands back |
| R21 | **Roles & permissions / multi-user** | (pattern) user avatars stack; lock icons flip open/closed per role row at words |
| R22 | **Mobile app screens** | same as above inside a phone frame instead of a browser; camera scales less (phone already vertical) |

## Story scenes (domain-agnostic templates)
- **Hook**: kinetic question word-by-word + N glass "record cards" of the domain (project / order / patient…)
  showing "?", then flipping ↑ green / ↓ red at the words of gain/loss, glitch back to "?".
- **Problem**: 3 chaos props that THIS audience really uses today — chat bubble (messaging app), paper
  (invoice/receipt/prescription) dropping into a drawer, notebook/Excel/sticky notes, a head with
  floating unknown numbers; then one consequence (money flying away / clock / angry message) + a red tint
  and a short shake; everything collapses into the centre.
- **Reveal**: collapse → flash → logo draws (brand mark outline → fill) + rosette rings → name blurs in →
  promise line word-by-word → a journey line from the first touchpoint to the final outcome of THIS domain
  (client → contract → execution → handover / patient → booking → visit → follow-up / order → kitchen →
  delivery).
- **Outro**: three glass cards with the product's three nouns (e.g. "your projects, your money, your team") → merge to the
  centre on "in one place" → flash → logo + name + slogan words → CTA pill + domain.

## Camera grammar
- Wide (s≈1) only on page change; then push in (s 1.2–1.8 in reels) on the widget being named.
- Move 0.3 s before W, duration 0.6–0.9 s, ease in-out. Never more than one move per spoken phrase.
- Return to wide before switching pages so the sidebar click reads.
