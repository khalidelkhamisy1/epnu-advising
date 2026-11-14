"""CUT the look-down time that has no speech in it (he glances at his notes before / after a sentence).
python3 trim_lookdowns.py cuts.json gaze.json [--db -45] [--apply]      (speech check uses each segment's own "audio" wav)
For every DOWN run (edit seconds, from gaze.py) that touches the head or tail of a kept segment, move the segment edge
past the look-down — but ONLY over audio quieter than --db (no word is ever clipped; speech keeps its 0.07 s pad).
Look-downs WHILE he speaks are left in the audio: list them in face.ts HIDE (the corner box slides away) or, in the
full-face intro, end the intro before them. Without --apply it only prints the plan. Rebuild edit + reframe afterwards."""
import argparse, json, wave
import numpy as np
ap = argparse.ArgumentParser(); ap.add_argument('cuts'); ap.add_argument('gaze')
ap.add_argument('--db', type=float, default=-45); ap.add_argument('--apply', action='store_true')
a = ap.parse_args()
D = json.load(open(a.cuts)); segs = D['segments']; down = json.load(open(a.gaze))['down']
cache = {}


def wav(p):
    if p not in cache:
        w = wave.open(p); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
        cache[p] = (x.reshape(-1, w.getnchannels()).mean(1) if w.getnchannels() > 1 else x, w.getframerate())
    return cache[p]


def quiet(path, t0, t1):
    x, sr = wav(path)
    return all(20 * np.log10(np.sqrt(np.mean(x[int(u * sr):int(u * sr) + int(.02 * sr)] ** 2)) + 1e-9) < a.db for u in np.arange(t0, t1, .02))
t = 0.0; changes = []
for s in segs:
    s['start'] = t; t += s['srcEnd'] - s['srcStart']
for s in segs:
    e0, e1 = s['start'], s['start'] + s['srcEnd'] - s['srcStart']
    for d0, d1 in down:
        if d0 <= e0 + .05 and d1 > e0:                                    # look-down at the segment head
            cut = min(d1 - e0, s['srcEnd'] - s['srcStart'] - .3)
            while cut > 0 and not quiet(s['audio'], s['srcStart'], s['srcStart'] + cut + .07):
                cut -= .02
            if cut > .1:
                changes.append(f"head {s['srcStart']:.2f} → {s['srcStart'] + cut:.2f}"); s['srcStart'] = round(s['srcStart'] + cut, 3)
        if d1 >= e1 - .05 and d0 < e1:                                    # look-down at the segment tail
            cut = min(e1 - d0, s['srcEnd'] - s['srcStart'] - .3)
            while cut > 0 and not quiet(s['audio'], s['srcEnd'] - cut - .12, s['srcEnd']):
                cut -= .02
            if cut > .1:
                changes.append(f"tail {s['srcEnd']:.2f} → {s['srcEnd'] - cut:.2f}"); s['srcEnd'] = round(s['srcEnd'] - cut, 3)
print(len(changes), 'silent look-down trims:'); print('\n'.join(changes) or '  none')
if a.apply and changes:
    t = 0.0
    for s in segs:
        s['start'] = round(t, 3); t += s['srcEnd'] - s['srcStart']
    D['duration'] = round(t, 3); json.dump(D, open(a.cuts, 'w'), ensure_ascii=False, indent=1); print('wrote', a.cuts, D['duration'], 's')
