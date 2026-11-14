"""Where are his eyes DOWN in the cut?  python3 gaze.py edit.mp4 OUT.json [--ref 0-6] [--open .86] [--pitch .025]
Per frame (FaceMesh): eyelid openness + head pitch, compared with the reference window (default the first 6 s = the hook,
where he looks into the lens). Writes OUT.json {"down": [[a,b],…], "good": [[a,b],…]} in EDIT seconds and prints both.
  down = lids < open×ref or head pitched down (smoothed, blinks ≤ 0.2 s ignored, runs ≥ 0.2 s, padded 0.12 s)
THE METRIC ONLY PROPOSES — verify every run and every window edge with facecmp.py sheets (full face, every 0.25 s)."""
import argparse, json
import cv2, numpy as np
import mediapipe as mp
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--ref', default='0-6'); ap.add_argument('--open', type=float, default=.86); ap.add_argument('--pitch', type=float, default=.025)
a = ap.parse_args()
cap = cv2.VideoCapture(a.src); fps = cap.get(5); W, H = int(cap.get(3)), int(cap.get(4))
fm = mp.solutions.face_mesh.FaceMesh(max_num_faces=1, refine_landmarks=True)
op, pt = [], []
while True:
    ok, f = cap.read()
    if not ok:
        break
    r = fm.process(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
    if not r.multi_face_landmarks:
        op.append(np.nan); pt.append(np.nan); continue
    L = r.multi_face_landmarks[0].landmark; P = lambda i: np.array([L[i].x * W, L[i].y * H])
    op.append(np.mean([(P(lo)[1] - P(up)[1]) / np.linalg.norm(P(c1) - P(c2)) for up, lo, c1, c2 in ((159, 145, 33, 133), (386, 374, 362, 263))]))
    pt.append((P(1)[1] - (P(33)[1] + P(263)[1]) / 2) / (P(152)[1] - P(10)[1]))
op, pt = np.array(op), np.array(pt); N = len(op)
r0, r1 = (int(float(v) * fps) for v in a.ref.split('-'))
o0, p0 = np.nanmedian(op[r0:r1]), np.nanmedian(pt[r0:r1])
sm = lambda x: np.convolve(np.nan_to_num(x, nan=0), np.ones(7) / 7, 'same')
bad = (sm(op) < a.open * o0) | (sm(pt) > p0 + a.pitch) | np.isnan(op)


def runs(mask, min_len):
    out, i = [], 0
    while i < N:
        if mask[i]:
            j = i
            while j < N and mask[j]:
                j += 1
            if (j - i) / fps >= min_len:
                out.append([i / fps, j / fps])
            i = j
        else:
            i += 1
    return out


g = ~bad; i = 0                                     # blinks (≤ 0.2 s) don't break a good window
while i < N:
    if not g[i]:
        j = i
        while j < N and not g[j]:
            j += 1
        if 0 < i and j < N and j - i <= int(.2 * fps):
            g[i:j] = True
        i = j
    else:
        i += 1
down = [[round(max(0, s - .12), 2), round(min(N / fps, e + .12), 2)] for s, e in runs(~g, .2)]
merged = []
for s, e in down:
    if merged and s - merged[-1][1] < .5:
        merged[-1][1] = e
    else:
        merged.append([s, e])
good = [[round(s, 2), round(e, 2)] for s, e in runs(g, 2.5)]
json.dump({'fps': fps, 'ref': a.ref, 'down': merged, 'good': good}, open(a.out, 'w'), indent=1)
print('DOWN (hide the face / cut):', ' '.join(f'{s:.2f}-{e:.2f}' for s, e in merged))
print('GOOD ≥2.5 s:', ' '.join(f'{s:.2f}-{e:.2f}' for s, e in good))
print('face-safe share: %.0f %%' % (100 * sum(e - s for s, e in good) / (N / fps)))
