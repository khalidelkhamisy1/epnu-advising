# Data scrub — no real data in the video, ever

The recordings come from a live system with real clients. Nothing from them may appear in the video,
the script, the VO text, file names, or your messages.

## 1 · Build `refs/forbidden.txt` (one value per line)
Go through every contact sheet and full frame. Collect:
- the logged-in user's name **and** title forms (e.g. "Eng. X", "Dr. X"; the avatar initial is fine to change);
- every person: full name + first name + family name separately (≥ 3 letters) — contacts, engineers,
  workers, clients, users in the activity log;
- companies, suppliers, workshops, brands of clients;
- project names, unit/location names, task/job names, sprint names if specific, item names, notes text;
- every amount and total shown, codes/IDs, phone numbers, e-mails, URLs/domains (incl. the browser bar
  and the status-bar link preview at the bottom of the recording), dates/times if specific;
- the product's own name when it contains a person's name.
Do NOT add generic UI labels (Dashboard, Add transaction, Completed ...) — those must stay.

## 2 · Invent a replacement cast — `refs/fake-data.md`
- One coherent fictional business: owner/user (e.g. "Sam Carter"), 1–2 extra users for the activity
  log, 3 projects with different types/areas, 5–6 contacts with roles that match the product's tags.
- Names: common names of the audience's country ({{AUDIENCE_LOCALE}}) that are **not** in forbidden.txt (check first names too).
- Amounts: round-ish, realistic for the domain, and **consistent** (income − expense = net shown;
  installments sum to the amount; per-project numbers match the dashboard).
- Dates: near-future months relative to today; phones like `0100 123 4567`; domains like
  `app.<brand>.app`; file names describing content ("living-room render.jpg", "ground-floor plan.pdf").
- Keep the same *kind* of data as the real system so the demo is believable.

## 3 · Enforce
- All on-screen data in `src/data/fake.ts` / page files only.
- `python3 scripts/scrub_check.py refs/forbidden.txt src` → must say `0 leak(s)`. Also run it on the
  script/VO text you wrote (`public/script.txt`) and `refs/words.txt` (the transcript of the user's VO —
  if a real name is spoken, tell the user which line to re-record).
- Visual check of the stills for anything image-based (screenshots embedded, avatars with photos) —
  never embed frames of the recording in the video.
- Never ship `refs/forbidden.txt` inside deliverables or skills.
