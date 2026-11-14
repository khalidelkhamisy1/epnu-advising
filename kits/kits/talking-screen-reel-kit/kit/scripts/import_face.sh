#!/usr/bin/env bash
# Usage: bash scripts/import_face.sh <cut-dir>      (the folder where scripts/cut produced aroll.mp4 + edit_voice.wav)
# → public/face.mp4 (the speaker's cut, face-tracked take, no audio)
# → public/voice.wav (the cut's RAW voice — untouched) → refs/words.txt (timing source) → DURATION in src/data/face.ts
set -euo pipefail
CUT="$1"
mkdir -p public refs
ffmpeg -v error -y -i "$CUT/aroll.mp4" -an -c:v copy public/face.mp4
cp "$CUT/edit_voice.wav" public/voice.wav
bash scripts/transcribe.sh public/voice.wav
D=$("${PYTHON:-python3}" -c "print(round(float(open('refs/duration.txt').read())+1.0,2))")
sed -i.bak "s/^export const DURATION = .*/export const DURATION = $D;/" src/data/face.ts && rm -f src/data/face.ts.bak   # GNU + BSD sed
echo "face + voice imported; DURATION = $D s → now index the screen (scripts/screen) and set INTRO_END / HIDE in src/data/face.ts"
