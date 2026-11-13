---
name: Academic Advising - Faculty of Pharmacy, EPNU
description: Mobile-first student-advising app; the category standard at full craft (quality bar Google Classroom + WhatsApp).
colors:
  navy: "#0b2a55"
  navy-2: "#143a70"
  blue: "#2f62c9"
  blue-hover: "#2652ac"
  blue-50: "#eaf0fb"
  blue-100: "#d5e1f6"
  ink: "#111418"
  ink-2: "#3a4351"
  muted: "#5a6577"
  bg: "#f4f6fa"
  surface: "#ffffff"
  surface-2: "#f7f9fc"
  line: "#e3e8f0"
  line-strong: "#cfd7e4"
  ok: "#1e7a4c"
  ok-bg: "#e4f3ea"
  warn: "#8a5300"
  warn-bg: "#fff2dc"
  danger: "#b42318"
  danger-bg: "#fdeceb"
  type-question: "#0b2a55"
  type-absence: "#2f62c9"
  type-regrade: "#6b46c1"
typography:
  display:
    fontFamily: "Cairo, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1.3
  title:
    fontFamily: "Cairo, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    lineHeight: 1.3
  heading:
    fontFamily: "Cairo, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Cairo, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.55
  small:
    fontFamily: "Cairo, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.5
  caption:
    fontFamily: "Cairo, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.4
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  pill: "999px"
spacing:
  s1: "4px"
  s2: "8px"
  s3: "12px"
  s4: "16px"
  s5: "24px"
  s6: "32px"
components:
  app-bar:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.surface}"
    height: "56px"
  button-primary:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    height: "44px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.blue-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.navy}"
    rounded: "{rounded.md}"
    height: "44px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "16px"
  tab-bar:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    height: "64px"
  tab-bar-active:
    backgroundColor: "{colors.blue-50}"
    textColor: "{colors.navy}"
  badge-waiting:
    backgroundColor: "{colors.warn-bg}"
    textColor: "{colors.warn}"
    rounded: "{rounded.pill}"
  badge-answered:
    backgroundColor: "{colors.ok-bg}"
    textColor: "{colors.ok}"
    rounded: "{rounded.pill}"
  badge-needs-reply:
    backgroundColor: "{colors.blue-50}"
    textColor: "{colors.blue}"
    rounded: "{rounded.pill}"
  bubble-mine:
    backgroundColor: "{colors.blue}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  bubble-theirs:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
---

## Overview
A working app for students and teaching-assistant advisors, Arabic-first (RTL) and phone-first. The owner chose the category standard on purpose: familiar patterns (bottom tab bar, cards, list rows, chat bubbles, floating action button) executed precisely, so a student knows where everything is before noticing the design. Identity comes from the faculty logos: navy app shell, royal-blue actions, near-black ink on white.

## Colors
- **Navy** (`navy`) is the shell: app bar, the student greeting card, selected chips, headings in key places.
- **Royal blue** (`blue`) is for actions only: primary buttons, the floating "new request" button, the student's own chat bubbles, links, focus rings. Never decorative.
- **Status colours** carry meaning and always come with an icon and a word: waiting (amber), answered (green), needs reply (blue, advisors), closed (grey). Green is never a brand colour.
- **One hue per request type**, used as a small dot everywhere: question = navy, absence = blue, regrade = violet.
- Ground is cool light grey (`bg`) with white surfaces; dividers are 1px hairlines (`line`).

## Typography
Cairo for everything (Arabic and Latin), loaded at 400/600/700/800. Fixed scale 12/14/16/18/22/28px; body 16px with line height 1.55. Headings 800 weight, balanced. Numbers in lists, weeks and times use tabular numerals. English course names are set `dir="ltr"` inside Arabic layouts.

## Layout
- Phones (default): one column, max 760px, 16px side padding; fixed bottom tab bar (64px + safe area); content padded so nothing hides behind it.
- Laptops (>= 960px): the tab bar becomes a 232px side navigation on the inline-start side; content centred up to 880px (admin up to 1100px). Same app, wider arrangement.
- Spacing on a 4px base (4/8/12/16/24/32). More space above a section heading than below it.
- Every screen leads with what needs the user now: the student's new-request action and latest requests; the advisor's "needs reply" list.

## Elevation & Depth
Flat by default: white surfaces with a 1px border. Two shadows only: `shadow-1` (subtle, on selected segments, chat bubbles and hovered type cards) and `shadow-2` (floating action button, menus, toasts). No coloured glows, no glass.

## Shapes
Radii 8 (small controls, week cells), 12 (buttons, inputs, list containers), 16 (cards, bubbles), pill (badges, chips, FAB). Chat bubbles flatten the corner nearest their sender.

## Components
- **App bar**: logo + app name + faculty line only. Install, notifications, language and sign-out live on the More page.
- **Tab bar**: four places per role. Student: Home, My requests (unread badge), Office hours, More. Advisor: Messages (needs-reply badge), My group, Office hours, More.
- **List row**: type dot + title (+ student and ID for staff), status badge, short date (time today, day + month otherwise), unread dot, chevron. Minimum 64px tall.
- **Segmented control**: status filters and lecture/section/lab; 40px segments in a 44px track.
- **Chips**: request-type filters, 36px, navy when selected.
- **Type cards**: the first step of a new request; 84px, coloured icon tile per type.
- **Week grid**: 15 cells (5 x 3), 44px each, no default selection.
- **Thread**: sticky header (back, title, type, status, staff-only menu with close/reopen), folded request details, day separators, bubbles, sticky composer with a round send button.
- **Slot card** (office hours): calendar-leaf date block, then advisor, time and place on stacked icon lines aligned to the start edge, seats badge, reason input and a full-width book button.
- **Empty states**: icon tile, one bold line, one hint line.
- **Toast**: dark, bottom, above the tab bar; tap to dismiss.

## Do's and Don'ts
- Do keep every touch target at least 44px.
- Do pair every status colour with an icon and a word.
- Do use drawn icons from `web/src/components/Icon.tsx` (24px grid, 1.8 stroke); never emoji as icons.
- Do word status for the reader: a student is "waiting for reply", an advisor sees "needs reply".
- Don't put more than four items in the tab bar; everything else goes to More.
- Don't reintroduce the gradient header, green brand colour, or a crowded top bar.
- Don't use tables on student-facing screens; use list rows. Tables stay for admin pages.
- Don't add decorative motion; transitions are 150-250ms and respect reduced motion.
