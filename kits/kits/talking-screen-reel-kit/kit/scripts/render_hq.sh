#!/usr/bin/env bash
# Usage: bash scripts/render_hq.sh [CompositionId=Reel] [name=reel]
# Highest-quality delivery: lossless PNG frames → H.264 High, CRF 12, x264 slow, yuv420p, AAC 320k.
# Optional master: MASTER=1 also writes a ProRes 422 HQ .mov for editing / re-encoding.
set -euo pipefail
ID="${1:-Reel}"; NAME="${2:-reel}"
mkdir -p out
"${PYTHON:-python3}" scripts/reel_check.py || { echo "ERROR: fix the reel_check findings before rendering" >&2; exit 1; }
AUDIO=false; [ -f public/voice.wav ] && AUDIO=true || echo "WARN: public/voice.wav missing — rendering without his voice"
npx remotion render "$ID" "out/$NAME.mp4" \
  --props="{\"showSafe\":false,\"withAudio\":$AUDIO}" \
  --codec=h264 --crf=12 --x264-preset=slow --image-format=png \
  --pixel-format=yuv420p --audio-bitrate=320k --concurrency=8
if [ "${MASTER:-0}" = "1" ]; then
  npx remotion render "$ID" "out/$NAME-master.mov" --props="{\"showSafe\":false,\"withAudio\":$AUDIO}" \
    --codec=prores --prores-profile=hq --image-format=png --concurrency=8
fi
ffprobe -v error -show_entries format=duration,bit_rate:stream=codec_name,width,height,r_frame_rate -of compact "out/$NAME.mp4"
# Guard: the deliverable is an Instagram Reel unless the user explicitly asked for 16:9
SIZE=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "out/$NAME.mp4")
if [ "$ID" = "Reel" ] && [ "$SIZE" != "1080,1920" ]; then echo "ERROR: expected 1080x1920 (9:16 Reel), got $SIZE" >&2; exit 1; fi
echo "OK size $SIZE"
# contact sheet of the RENDER (30 tiles over the whole reel) - read it, then the transition stills, before delivery
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "out/$NAME.mp4")
ffmpeg -v error -y -i "out/$NAME.mp4" -vf "fps=30/$DUR,scale=216:-1,tile=6x5" -frames:v 1 "out/$NAME-contact.jpg"
echo "contact sheet: out/$NAME-contact.jpg   next: python scripts/reel_check.py --deliver"
