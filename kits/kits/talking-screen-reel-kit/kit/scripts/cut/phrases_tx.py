"""Transcribe every detected phrase separately (to spot retakes and keep the LAST take).
python3 phrases_tx.py cuts_raw.json OUT.json [--model $WHISPER_MODEL] [--lang $WHISPER_LANG]
cuts_raw.json = output of `silence_cut.py plan` (segments with clip/audio/srcStart/srcEnd).
Prints: idx clip start end text — short stock phrases (subtitle credits, 'thanks', 'subscribe') are often Whisper noise."""
import argparse, json, os, subprocess, sys, tempfile


def whisper_cmd():  # WHISPER_CMD = whisper-cli, or whisper_fw.py run by WHISPER_PY (a Python with faster-whisper)
    c = os.environ.get('WHISPER_CMD', 'whisper-cli')
    return [os.environ.get('WHISPER_PY', sys.executable), c] if c.endswith('.py') else [c]



ap = argparse.ArgumentParser()
ap.add_argument('cuts'); ap.add_argument('out')
ap.add_argument('--model', default=os.environ.get('WHISPER_MODEL', 'ggml-large-v3-turbo.bin'))
ap.add_argument('--lang', default=os.environ.get('WHISPER_LANG', 'auto'))
a = ap.parse_args()
segs = json.load(open(a.cuts))['segments']
t = tempfile.mkdtemp(); res = []
for i, s in enumerate(segs):
    f = os.path.join(t, f'{i:03d}.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(max(0, s['srcStart'] - .05)), '-to', str(s['srcEnd'] + .05),
                    '-i', s['audio'], '-ar', '16000', '-ac', '1', f], check=True)
    r = subprocess.run(whisper_cmd() + ['-m', a.model, '-f', f, '-l', a.lang, '-np', '-nt'], capture_output=True, text=True, encoding='utf-8')
    txt = ' '.join(r.stdout.split())
    res.append({'idx': i, 'clip': s['clip'], 'srcStart': s['srcStart'], 'srcEnd': s['srcEnd'], 'text': txt})
    print(i, s['clip'], s['srcStart'], s['srcEnd'], txt, flush=True)
json.dump(res, open(a.out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
