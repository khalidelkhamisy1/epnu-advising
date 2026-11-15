---
name: login-scheme
description: How students and advisors sign in
type: decision
---
Student: student ID + initial password = national ID; on first login the site asks to change or keep it.
Advisors: the AI creates one password per advisor in a local sheet (private/), never committed. One admin: the user.

**Why:** user choices (2026-11-11). Risk told to user: national ID is known to others; user chose keep-or-change.
**How to apply:** Supabase Auth uses an internal email built from the ID (never mailed); a profile flag marks first login.
**Reconfirmed 2026-11-15:** an admin password reset also goes back to the national ID (0010). Owner: not a problem, keep it; reviewers should not raise it again.
