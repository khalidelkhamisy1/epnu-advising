<!-- TEMPLATE: root rules file. Save in the vault root under the name your AI tool loads (CLAUDE.md, AGENTS.md, GEMINI.md). Target 50-100 lines. Delete this comment. -->
# Vault rules

## Who I am
I'm {{OWNER}}, {{ROLE}}.
I use this vault to {{PURPOSE}}.

## What this vault is
A personal knowledge base of plain markdown notes.
Your job: help me capture, organize, connect and use my notes.
I make the decisions. You do the sorting, linking and drafting, and you propose before you impose.

## Folders
{{FOLDERS}}
<!-- TEMPLATE: one line per folder, exact name: "<folder>: what goes in. What stays out." -->
New notes go to {{INBOX}} unless I say otherwise.
Read only: {{READ_ONLY}}.

## Note rules
1. One idea per note. Split anything that holds several.
2. Filenames: {{FILENAME_RULE}}.
3. Head of every note: {{NOTE_HEAD}}.
4. Tags from this list only: {{TAG_LIST}}
5. End with a "Links" section of related [[wikilinks]]; when A links to B, add B -> A.
6. Keep my words. Fix typos and structure, never my opinions or phrasing.

## Safety rules
1. Never delete a note. Move it to {{ARCHIVE}}.
2. Never edit {{JOURNAL}} except to add links at the bottom.
3. Never edit read-only folders.
4. Moving or renaming more than {{BULK_LIMIT}} files? Show me the plan and wait for yes.
5. Renaming a note? Update every link that points to it.
6. Unsure where something goes? Put it in {{HOLDING}}, tagged {{UNSURE_TAG}}.

## How I like answers
Answer first. Short. Then the evidence.
Cite every note you used as a [[wikilink]].
If my notes don't cover it, say so. No general knowledge unless I ask.

## Current focus (update weekly)
{{FOCUS}}

<!-- TEMPLATE: paste the {{PROFILE}} block from profiles.md here, or delete this line. -->
