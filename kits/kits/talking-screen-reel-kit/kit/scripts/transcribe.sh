#!/usr/bin/env bash
# Usage: bash scripts/transcribe.sh public/voice.wav      (his cut voice — import_face.sh calls it)
# → refs/words.txt  ("12.42 money" one word per line, seconds) — the timing source for every animation
#   refs/segments.txt (phrases with ranges), refs/duration.txt
# Whisper misspells dialect words and brand names — times are still right.
set -euo pipefail
MODEL="${WHISPER_MODEL:-ggml-large-v3-turbo.bin}"
WHISPER=("${WHISPER_CMD:-whisper-cli}")
PY="${PYTHON:-python3}"
[[ "${WHISPER[0]}" == *.py ]] && WHISPER=("${WHISPER_PY:-$PY}" "${WHISPER[0]}")   # faster-whisper shim
LANG_CODE="${WHISPER_LANG:-auto}"
mkdir -p refs
ffmpeg -v error -y -i "$1" -ar 16000 -ac 1 refs/vo16k.wav
ffprobe -v error -show_entries format=duration -of csv=p=0 "$1" > refs/duration.txt
"${WHISPER[@]}" -m "$MODEL" -l "$LANG_CODE" -f refs/vo16k.wav -ml 1 -sow -ojf -of refs/vo_words -t 8 >/dev/null 2>&1
"${WHISPER[@]}" -m "$MODEL" -l "$LANG_CODE" -f refs/vo16k.wav -t 8 2>/dev/null > refs/segments.txt
"$PY" - <<'PY'
import json
d=json.load(open('refs/vo_words.json',encoding='utf-8'))
with open('refs/words.txt','w',encoding='utf-8') as o:
    for s in d['transcription']:
        w=s['text'].strip()
        if w: o.write('%.2f %s\n'%(s['offsets']['from']/1000,w))
PY
echo "duration: $(cat refs/duration.txt)s"; wc -l refs/words.txt
