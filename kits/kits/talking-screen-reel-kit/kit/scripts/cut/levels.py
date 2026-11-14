"""95th-percentile level (20 ms frames) of every segment in a cuts file — finds BACKGROUND VOICES.
python3 levels.py cuts.json [--below -40]
His speech sits around −22…−32 dB; a short segment at ≈ −45 dB or lower is someone else talking in the room → drop it."""
import json, sys, wave
import numpy as np
cache = {}
def load(p):
    if p not in cache:
        w = wave.open(p); sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
        if w.getnchannels() > 1: x = x.reshape(-1, w.getnchannels()).mean(1)
        cache[p] = (x, sr)
    return cache[p]
below = float(sys.argv[sys.argv.index('--below') + 1]) if '--below' in sys.argv else 0
for i, s in enumerate(json.load(open(sys.argv[1]))['segments']):
    x, sr = load(s['audio']); seg = x[int(s['srcStart'] * sr):int(s['srcEnd'] * sr)]; h = int(sr * .02); n = len(seg) // h
    db = [20 * np.log10(np.sqrt(np.mean(seg[k * h:(k + 1) * h] ** 2)) + 1e-9) for k in range(n)] or [-99]
    p = np.percentile(db, 95)
    if p < below or not below:
        print(i, s['srcStart'], s['srcEnd'], round(float(p), 1), s.get('note', ''))
