#!/usr/bin/env bash
# Usage: bash scripts/color_at.sh refs/frames/r1_005.jpg X Y   → #RRGGBB of that pixel (sample UI colours)
set -euo pipefail
ffmpeg -v error -i "$1" -vf "crop=1:1:$2:$3" -f rawvideo -pix_fmt rgb24 - | od -An -tx1 | tr -d ' \n' | sed 's/^/#/' ; echo
