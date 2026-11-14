#!/usr/bin/env bash
# Usage: bash scripts/compare.sh refs/frames/r1_007.jpg out/stills/t12.png out/compare_dashboard.jpg
# Side-by-side REAL (left) vs OURS (right), same height — check the UI is the same: layout, labels, colours, spacing.
set -euo pipefail
ffmpeg -v error -y -i "$1" -i "$2" -filter_complex "[0]scale=-1:900[a];[1]scale=-1:900[b];[a][b]hstack=inputs=2" -q:v 3 "$3"
echo "$3"
