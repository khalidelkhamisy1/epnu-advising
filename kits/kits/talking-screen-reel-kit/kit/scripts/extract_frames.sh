#!/usr/bin/env bash
# Usage: bash scripts/extract_frames.sh rec1.mov [rec2.mov ...]
# → refs/frames/rN_XXX.jpg (1 frame / second, full res) + refs/frames/sheet_rN_K.jpg (3×3 contact sheets to READ)
# Read EVERY sheet: build refs/ui-spec.md (layout, labels, colours) and refs/forbidden.txt (all real data).
set -euo pipefail
mkdir -p refs/frames
i=0
for f in "$@"; do
  i=$((i+1))
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
  ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$f" | sed "s/^/r$i size: /"
  echo "r$i duration: $dur s"
  ffmpeg -v error -y -i "$f" -vf "fps=1" -q:v 2 "refs/frames/r${i}_%03d.jpg"
  ffmpeg -v error -y -i "$f" -vf "fps=1/1.5,scale=900:-1,tile=3x3" -q:v 3 "refs/frames/sheet_r${i}_%02d.jpg"
done
ls refs/frames | grep sheet
