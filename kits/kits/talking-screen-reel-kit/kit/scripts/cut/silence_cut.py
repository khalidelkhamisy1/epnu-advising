#!/usr/bin/env python3
"""Silence cut in two steps so you can edit the plan by hand (retakes, doubled words, cut-off endings).

1) plan:  python3 silence_cut.py plan --clip v1.mp4 v1_clean.wav --clip v2.mp4 v2_clean.wav [--limit 1 59.2] --out cuts.json
2) edit cuts.json if needed (drop flubbed segments, move a srcEnd to keep/remove a word)
3) build: python3 silence_cut.py build cuts.json --out edit.mp4 [--hflip] [--vf "<grade filters>"] [--crf 10]
   --hflip = mirror the picture horizontally (selfie-style takes of the owner, REEL-METHOD rule 5)

Speech detection uses the energy envelope of the CLEAN audio (silencedetect fails after loudness
normalization). Gaps < MIN_GAP are kept (natural rhythm); phrases get PRE/POST padding;
every cut gets 15-20 ms audio fades so there are no clicks. Video clips should already be
color-converted (HDR -> SDR) or pass --vf.
"""
import argparse, json, os, subprocess, wave
import numpy as np

PRE, POST, MIN_GAP, FPS = 0.08, 0.12, 0.30, 30


def speech(path, limit=None):
    w = wave.open(path)
    sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
    if w.getnchannels() > 1:
        x = x.reshape(-1, w.getnchannels()).mean(1)
    if limit:
        x = x[:int(limit * sr)]
    hop = int(sr * 0.02)
    n = len(x) // hop
    db = np.array([20 * np.log10(np.sqrt(np.mean(x[i * hop:(i + 1) * hop] ** 2)) + 1e-9) for i in range(n)])
    voiced = db[db > -80]
    floor = np.percentile(db, 10)
    loud = np.percentile(voiced, 80) if len(voiced) else -20
    act = db > max(floor + 0.35 * (loud - floor), loud - 24)
    segs, i = [], 0
    while i < n:
        if act[i]:
            j = i
            while j < n and act[j]:
                j += 1
            segs.append([i * 0.02, j * 0.02]); i = j
        else:
            i += 1
    segs = [s for s in segs if s[1] - s[0] >= 0.06]
    merged = [segs[0]]
    for s in segs[1:]:
        if s[0] - merged[-1][1] < MIN_GAP:
            merged[-1][1] = s[1]
        else:
            merged.append(s)
    dur = n * 0.02
    snap = lambda t: round(round(t * FPS) / FPS, 4)
    return [[snap(max(0, a - PRE)), snap(min(dur, b + POST))] for a, b in merged]


def plan(a):
    limits = {int(k) - 1: float(v) for k, v in (a.limit or [])}
    segs = []
    for ci, (video, audio) in enumerate(a.clip):
        for s, e in speech(audio, limits.get(ci)):
            segs.append({'clip': ci, 'video': os.path.abspath(video), 'audio': os.path.abspath(audio), 'srcStart': s, 'srcEnd': e})
    restart(segs)
    json.dump({'segments': segs, 'duration': total(segs)}, open(a.out, 'w'), indent=1)
    print(f'{len(segs)} segments, {total(segs):.2f}s  -> {a.out} (edit it, then run build)')


def restart(segs):
    t = 0.0
    for s in segs:
        s['start'] = round(t, 3); t += s['srcEnd'] - s['srcStart']


def total(segs):
    return round(sum(s['srcEnd'] - s['srcStart'] for s in segs), 3)


def build(a):
    d = json.load(open(a.cuts)); segs = d['segments']
    restart(segs); d['duration'] = total(segs); json.dump(d, open(a.cuts, 'w'), indent=1)
    vids = sorted({s['video'] for s in segs}); auds = sorted({s['audio'] for s in segs})
    inputs = sum([['-i', v] for v in vids] + [['-i', x] for x in auds], [])
    vi = {v: i for i, v in enumerate(vids)}; ai = {x: len(vids) + i for i, x in enumerate(auds)}
    parts, labels = [], []
    for k, s in enumerate(segs):
        dd = s['srcEnd'] - s['srcStart']
        parts.append(f"[{vi[s['video']]}:v]trim=start={s['srcStart']}:end={s['srcEnd']},setpts=PTS-STARTPTS,fps={FPS}[v{k}]")
        parts.append(f"[{ai[s['audio']]}:a]atrim=start={s['srcStart']}:end={s['srcEnd']},asetpts=PTS-STARTPTS,"
                     f"afade=t=in:d=0.015,afade=t=out:st={dd - 0.02:.3f}:d=0.02[a{k}]")
        labels.append(f'[v{k}][a{k}]')
    parts.append(f"{''.join(labels)}concat=n={len(segs)}:v=1:a=1[cv][ca]")
    vf = ",".join(x for x in (("hflip" if a.hflip else ""), a.vf) if x)
    parts.append(f"[cv]{vf + ',' if vf else ''}format=yuv420p[ov]")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', ';'.join(parts), '-map', '[ov]', '-map', '[ca]',
                    '-c:v', 'libx264', '-crf', str(a.crf), '-preset', 'slow', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', a.out], check=True)
    print('wrote', a.out, d['duration'], 's')


ap = argparse.ArgumentParser()
sub = ap.add_subparsers(dest='cmd', required=True)
p = sub.add_parser('plan'); p.add_argument('--clip', nargs=2, action='append', required=True, metavar=('VIDEO', 'CLEAN_WAV'))
p.add_argument('--limit', nargs=2, action='append', metavar=('CLIP_NO', 'SECONDS'), help='only use the first N seconds of clip k (1-based)')
p.add_argument('--out', default='cuts.json')
b = sub.add_parser('build'); b.add_argument('cuts'); b.add_argument('--out', default='edit.mp4'); b.add_argument('--vf', default=''); b.add_argument('--hflip', action='store_true', help='mirror horizontally (selfie-style takes, REEL-METHOD rule 5)')
b.add_argument('--crf', type=int, default=10)
a = ap.parse_args()
plan(a) if a.cmd == 'plan' else build(a)
