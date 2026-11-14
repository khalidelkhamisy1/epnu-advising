"""Find moments he looks DOWN (reading) so his face is never shown then.
python3 lookdown.py EDIT.mp4 OUTDIR [--windows "0-1.6,7.8-12.5"]
1) FaceMesh metrics per frame: eyelid openness and head pitch → candidate runs (≥0.2 s) → OUTDIR/lookdown.json
2) Eye-crop contact sheets every 0.25 s (timestamps burned in) over the windows (default: whole video) → OUTDIR/eyes_*.jpg
   LOOK AT THE SHEETS — they are the truth; the metric only proposes. Hide every look-down under a graphic (voice continues)."""
import argparse, json, os
import cv2, numpy as np
import mediapipe as mp
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('out'); ap.add_argument('--windows', default='')
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
cap = cv2.VideoCapture(a.src); fps = cap.get(5); W, H = int(cap.get(3)), int(cap.get(4))
fm = mp.solutions.face_mesh.FaceMesh(max_num_faces=1, refine_landmarks=True)
op, pt, cx, cy = [], [], [], []
while True:
    ok, f = cap.read()
    if not ok:
        break
    r = fm.process(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
    if not r.multi_face_landmarks:
        op.append(np.nan); pt.append(np.nan); cx.append(np.nan); cy.append(np.nan); continue
    L = r.multi_face_landmarks[0].landmark; P = lambda i: np.array([L[i].x * W, L[i].y * H])
    o = [(P(lo)[1] - P(up)[1]) / np.linalg.norm(P(c1) - P(c2)) for up, lo, c1, c2 in ((159, 145, 33, 133), (386, 374, 362, 263))]
    op.append(np.mean(o)); pt.append((P(1)[1] - (P(33)[1] + P(263)[1]) / 2) / (P(152)[1] - P(10)[1]))
    e = (P(33) + P(263)) / 2; cx.append(e[0]); cy.append(e[1])
op, pt = np.array(op), np.array(pt); N = len(op)
sm = lambda x: np.convolve(np.nan_to_num(x, nan=np.nanmedian(x)), np.ones(5) / 5, 'same')
ops, pts = sm(op), sm(pt)
down = (ops < .80 * np.nanmedian(op)) | (pts > np.nanmedian(pt) + .035)
runs, i = [], 0
while i < N:
    if down[i]:
        j = i
        while j < N and (down[j] or (j + 1 < N and down[j + 1])):
            j += 1
        if (j - i) / fps >= .2:
            runs.append([round(i / fps, 2), round(j / fps, 2)])
        i = j
    else:
        i += 1
json.dump({'runs': runs}, open(os.path.join(a.out, 'lookdown.json'), 'w')); print('candidate look-down runs:', runs)
wins = [tuple(map(float, w.split('-'))) for w in a.windows.split(',') if w] or [(0, N / fps)]
ts = [t for s, e in wins for t in np.arange(s, e, .25)]
cxs, cys = np.nan_to_num(np.array(cx), nan=W / 2), np.nan_to_num(np.array(cy), nan=H / 3)
cap = cv2.VideoCapture(a.src); tiles = []
for t in ts:
    fi = min(int(t * fps), N - 1); cap.set(cv2.CAP_PROP_POS_FRAMES, fi); ok, f = cap.read()
    if not ok:
        continue
    hw = int(W * .17); x = int(np.clip(cxs[fi] - hw, 0, W - 2 * hw)); y = int(np.clip(cys[fi] - hw * .45, 0, H - hw))
    im = Image.fromarray(cv2.cvtColor(cv2.resize(f[y:y + hw, x:x + 2 * hw], (260, 130)), cv2.COLOR_BGR2RGB))
    d = ImageDraw.Draw(im); d.rectangle((0, 0, 62, 18), fill=(0, 0, 0)); d.text((3, 3), f'{t:.2f}', fill=(255, 255, 0)); tiles.append(im)
for s in range(0, len(tiles), 64):
    ch = tiles[s:s + 64]; sh = Image.new('RGB', (8 * 260, ((len(ch) + 7) // 8) * 130))
    for i, tl in enumerate(ch):
        sh.paste(tl, ((i % 8) * 260, (i // 8) * 130))
    sh.save(os.path.join(a.out, f'eyes_{s // 64}.jpg'), quality=85)
print('sheets in', a.out)
