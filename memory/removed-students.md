---
name: removed-students
description: Students the owner removed from the live site by hand; never re-import them
metadata:
  type: project
---

24311310 (Third Year, AG-10) was deleted from the live database on 2026-11-13 at the owner's request ("امسح بياناته").
It had no login, messages or courses. data/clean/students.json is generated from the sources and still lists it.

25311201 (Second Year, AG-05) got its national ID on 2026-11-13; account active, first password = national ID.

**Why:** the owner decides who stays; the sources still contain 24311310.
**How to apply:** if students are ever re-imported (harness/import_supabase.py), skip 24311310. Related: [[left-students]].
