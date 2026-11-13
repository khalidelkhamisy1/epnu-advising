---
version: 1
slug: "web-src"
primary_target: "web/src"
related_targets: []
---

# Surface: the whole advising app (web/src) - Operate

Scope: every screen for students and advisors, mobile-first (375-414px), same app widened on laptop; admin pages restyled, not redesigned.
Audience/job: students send absence / regrade / question requests and read replies; advisors triage and answer their groups' requests.
Owner decisions: requests first on the student home; advisors on phone and laptop equally; navy palette from the logos (no green brand colour); course picker only when a request needs it; only advisors close conversations; quality bar Google Classroom + WhatsApp.

## Direction contract
THESIS: A familiar student-portal app done at full craft: the student's next request and the advisor's waiting requests are always one tap away. Refuses the current long single page with top tabs and a crowded header.
OWN-WORLD: White cards on a cool light ground, navy #0B2A55 app bar and selected states, royal blue #2F62C9 for primary actions, near-black ink, status chips with icon plus text, one hue per request type, Cairo throughout, 44px targets, hairline dividers, one soft elevation for the floating button only.
STORY: The student opens the app, sees a greeting with their advisor, taps "طلب جديد", picks a type card, fills a short form and sends; replies arrive as a WhatsApp-style conversation with an unread dot. The advisor opens to "محتاج رد" with a count, answers in a chat, exports a type to Excel.
FIRST VIEWPORT: Phone: compact navy app bar (logo, title); greeting card with group and advisor and a full-width "طلب جديد" button; "طلباتي" card listing the latest three with type chip, status chip and unread dot; bottom tab bar (الرئيسية, طلباتي, المواعيد, المزيد) with a badge; floating + on the requests list. Laptop: same app bar, side navigation replaces the bottom bar, content in a centred column.
FORM: The category standard (canon), chosen by the owner; seed:63c0ad12c1ead78e (canon).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
