# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Students** (~1,800, Clinical Pharmacy program, years 1-4, Faculty of Pharmacy, East Port Said National University). Arabic-first (RTL), mostly on phones (375-414px), often on campus Wi-Fi between lectures. Their job: send a request to their academic advisor (absence, midterm regrade, general question) and get the answer.
- **Advisors** (~29 teaching assistants; each advises one or two student groups). Work equally on phone (quick replies between labs) and laptop (reviewing many requests, Excel export). Their job: triage and answer their groups' requests, announce to the group, keep notes on students.
- **Admin** (one person, also an advisor): manages students, groups, course coordinators, course list, and can read every conversation.

## Product Purpose
Replace scattered WhatsApp/paper requests with one place where every student request reaches the right advisor in a structured form, and the student sees the answer. Success: a student sends an absence or regrade request in under a minute on a phone, and the advisor can act on all pending requests without asking follow-up questions.

## Positioning
Built on the faculty's real data: each student is already placed in their advising group with their advisors, the course list follows the program bylaw by semester, and requests carry structured rows (course, lecture/section/lab, week) that export straight to Excel for course coordinators.

## Operating Context
- Login = student ID; first password = national ID (changed or kept on first login). Advisors get logins from the admin.
- Request types: general question; absence (several rows: registered course + lecture/section/lab + week 1-15, one comment); midterm regrade (several registered courses + comment). Each request is one conversation thread.
- Students pick their registered courses (any year, current term) - asked the first time a request needs them, editable later.
- Conversations are deleted automatically 30 days after their last message.
- Installable PWA with Web Push; open pages refresh every 5 seconds.
- Office hours: advisors publish slots, students book them. Group announcements from advisors.
- Advisor duties shown on the site: course coordination and attendance duty only (sections/labs removed by the owner, 2026-11-13).

## Capabilities and Constraints
- Stack (existing): React 18 + Vite + TypeScript, Supabase (Postgres + RLS, Auth, Edge Function), Vercel Hobby. Free tiers only.
- AR/EN toggle; Arabic is the default and primary language.
- Privacy: national ID and phone are visible to the admin only; advisors see only their groups; students see only their own threads.
- Only advisors (and admin) close a conversation (owner decision, 2026-11-13).
- Open decisions: attachments (e.g. medical notes) are not supported; other request types (wrong attendance record, missed exam excuse, coursework mark error, lab group change) are proposed but not built.

## Brand Commitments
- Faculty of Pharmacy and East Port Said National University logos (web/public/pharmacy-logo.png, web/public/epnu-logo.png).
- Colors follow the logos: navy blue as the main color, with the logos' royal blue and near-black; no green as a brand color (owner, 2026-11-13).
- Font: Cairo (Arabic + Latin).
- Design direction (owner, 2026-11-13): the category standard on purpose, a familiar student-portal app executed at full craft. Quality bar: Google Classroom (clean lists, classes, posts) and WhatsApp (instant conversations, unread counts, one-thumb use).

## Evidence on Hand
Real data: student roster, groups, advisors, course coordinators, attendance duties, program bylaw course plan. No testimonials, usage metrics or screenshots of real conversations exist; do not invent them.

## Product Principles
1. The student's request is the product: sending one must be the fastest, most obvious thing on the phone.
2. Every screen answers "what needs me now?" - unanswered requests for advisors, unread replies for students.
3. Structured beats free text: rows the advisor and coordinator can act on without a follow-up.
4. Arabic-first and phone-first; the laptop view is a wider arrangement of the same app, not a different one.
5. Private by default: nobody sees more than their role needs.

## Accessibility & Inclusion
Arabic RTL with English toggle; touch targets at least 44px; text contrast WCAG AA; works on low-end Android phones and campus Wi-Fi.
