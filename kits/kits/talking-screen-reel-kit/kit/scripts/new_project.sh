#!/usr/bin/env bash
# Usage: bash new_project.sh <project-dir> [screen-recording.mov ...]
# Copies the kit, installs deps (+ Mode B reference frames if recordings are given).
# The talking take is cut separately (scripts/cut, SKILL.md step 1) → scripts/import_face.sh;
# the screen is understood with scripts/screen/index_screen.py (SKILL.md step 2).
set -euo pipefail
KIT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$1"; shift
mkdir -p "$DEST"
tar -C "$KIT" --exclude=./node_modules --exclude=./out --exclude=./refs -cf - . | tar -C "$DEST" -xf -   # rsync is not on every OS
cd "$DEST"
npm i --silent
mkdir -p refs public out cut
if [ $# -gt 0 ]; then bash scripts/extract_frames.sh "$@"; fi
echo "Project ready in $DEST"
