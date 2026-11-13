---
name: live-test-account
description: The owner's own test student on the live site (login "user") and how to remove it
metadata:
  type: project
---

On 2026-11-13 the owner asked for an easy test student on the LIVE site, overriding the earlier "no test accounts on live" rule for this one account.
Login "user" (password chosen by the owner; see private/live_test_student.sql), student id "user", group TEST (cohort "Test"), only advisor = the admin (Khaled El Khamisy), all 33 courses registered, no forced password change.
SQL and removal lines: private/live_test_student.sql. Verified: sign-in works and it sees no other student.

**Why:** owner wants to try the site from a phone without a real student's credentials.
**How to apply:** keep it out of real reports and counts (group TEST); remove it when the owner says testing is over. Related: [[removed-students]].
