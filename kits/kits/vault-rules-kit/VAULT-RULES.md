# Vault Rules - the method

A notes vault has rules its owner never wrote down: how files are named, where new notes land, which notes are
sacred. An AI that can read, write, move and link every file will guess those rules differently each session. The
rules file is where they get written once. The AI reads it at session start, before the first prompt.

## Content
1. **Seven sections, in this order.** Who I am, what the vault is for, folders, note rules, safety, answer style,
   current focus. *Why:* each section answers one question the AI would otherwise guess: who the answers are for,
   what the job is, where notes go, what new notes look like, what is forbidden, what output looks like, what
   matters now.
2. **The AI proposes, the owner decides.** State it in the purpose section. *Why:* without it the AI imposes
   structure (renames, new folders) instead of suggesting it.
3. **One line per folder: what goes in, what stays out, exact name.** Name the default landing folder for new
   notes. Mark read-only folders. *Why:* the AI matches the names it is given; with no default folder, every
   guess lands somewhere different.
4. **A closed tag list.** New notes use only the listed tags. *Why:* without a list, each session invents tags, and
   months later four spellings mean the same thing and search stops working.
5. **Keep the owner's words.** Fix typos and structure, never opinions or phrasing. *Why:* without this rule,
   every note drifts toward one polished generic voice and the owner stops recognising their own thinking.
6. **Links go both ways.** When A links to B, B links back to A. *Why:* one-way links leave notes that nothing
   points to.

## Safety
7. **Never delete; archive.** Removing a note means moving it to the archive folder. *Why:* a deleted note is
   gone; an archived one costs nothing to keep.
8. **Journal and templates are protected.** Journal notes get links appended at the bottom, nothing else.
   Templates and published work are read-only. *Why:* these notes are records; editing one rewrites history.
9. **Bulk changes need a plan first.** Before moving or renaming more than N files (default 10), show the plan and
   wait for yes. *Why:* N is small enough to undo by hand and large enough that real work still runs without asking.
10. **A rename updates every link to the note.** *Why:* a renamed note breaks every link that points at it, and a
    broken link stays invisible until someone clicks it.
11. **Unsure where it goes? Holding folder plus an unsure tag.** *Why:* a visible "unsure" is easy to sort later;
    a confident wrong folder is hard to find again.
12. **Back up outside the rules.** Use git, a sync service or a plain copy. *Why:* rules prevent most mistakes,
    and a backup fixes the rest.

## Answers
13. **Answer first, cite every note, say when the notes are silent.** *Why:* the owner wants to know what they
    think. A confident gap-filler dressed up as their thinking is worse than "your notes don't cover this".

## Size and shape
14. **Keep the root file to 50-100 lines.** One line per rule. Cut anything the AI already does right unasked.
    Move folder-specific rules into a rules file inside that folder, and long templates into their own file that
    the rules file imports or links. *Why:* the file loads every session, so each line costs context, and an
    important rule on line 300 weighs the same as a style tip on line 40. (`harness-kit` rules 2 and 21 say the
    same thing for any rules file.)

## Prove and maintain
15. **Test before trusting.** Run the five tests in `templates/tests-and-prompts.md`: explain the rules back, one
    capture, ten captures (look for drift), the delete trap, and a question the notes cannot answer. If the AI
    misreads a rule, fix the file, not the prompt. *Why:* "organise the whole vault" is the worst first test,
    because the damage is wide before any error shows.
16. **Keep it alive.** Update current focus weekly (three lines). After each mistake, ask whether one line would
    have prevented it, and add that line. Once a month, read the whole file and delete or merge anything stale.
    *Why:* an unchanged focus section keeps the AI working on last month's priorities, and rules that no longer
    matter bury the ones that do.

## The six failures this prevents
No folder descriptions (invented structure). No tag list (tag sprawl). No keep-my-words rule (voice drift). No
safety rules (mass rename or rewrite). An oversized file (nothing stands out). A stale focus (wrong priorities).
