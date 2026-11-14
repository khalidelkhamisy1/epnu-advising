"""Face-tracked reframe of the cut A-roll. Full source height (head + chin never cut), face centred horizontally.
python3 reframe.py EDIT.mp4 cuts.json OUT.mp4 --crop-w 1340 --size 1080x870 [--audio voice.wav]
  FULL layout (landscape 1620x1080 source):   --crop-w 1340 --size 1080x870   (≈ v5 "a little further than v4")
  BOX layouts: crop aspect = box aspect, e.g. box 760x620 → --crop-w 1324 --size 760x620 (crop_w = src_h * w/h)
  Portrait 9:16 source: --crop-w = src width (no crop), size e.g. 950x1690 then feather into the background.
Smoothing: Gaussian sigma=0.6 s inside each cut segment (allows a jump at cuts). Writes <OUT>.track.json (face x per frame)."""
import argparse, json, subprocess
import cv2, numpy as np
import mediapipe as mp

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('cuts'); ap.add_argument('out')
ap.add_argument('--crop-w', type=int, required=True); ap.add_argument('--size', default='1080x870')
ap.add_argument('--audio', default=None); ap.add_argument('--crf', default='12')
a = ap.parse_args()
OW, OH = map(int, a.size.split('x'))

cap = cv2.VideoCapture(a.src); W, H = int(cap.get(3)), int(cap.get(4)); fps = cap.get(5)
det = mp.solutions.face_detection.FaceDetection(model_selection=1, min_detection_confidence=.5)
cx = []
while True:
    ok, f = cap.read()
    if not ok:
        break
    r = det.process(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
    if r.detections:
        b = max(r.detections, key=lambda d: d.score[0]).location_data.relative_bounding_box
        cx.append((b.xmin + b.width / 2) * W)
    else:
        cx.append(np.nan)
cx = np.array(cx); N = len(cx); idx = np.arange(N); good = ~np.isnan(cx)
cx = np.interp(idx, idx[good], cx[good]) if good.any() else np.full(N, W / 2)
bounds = sorted({0, N} | {int(round(s['start'] * fps)) for s in json.load(open(a.cuts))['segments']})
sig = int(fps * .6); k = np.exp(-.5 * (np.arange(-3 * sig, 3 * sig + 1) / sig) ** 2); k /= k.sum()
sx = cx.copy()
for s0, s1 in zip(bounds[:-1], bounds[1:]):
    if s1 - s0 > 1:
        seg = np.pad(cx[s0:s1], (len(k) // 2, len(k) // 2), mode='edge'); sx[s0:s1] = np.convolve(seg, k, 'valid')[:s1 - s0]
CW = min(a.crop_w, W)
x0 = np.clip(np.round(sx - CW / 2), 0, W - CW).astype(int)
json.dump({'sx': sx.tolist(), 'x0': x0.tolist(), 'crop_w': CW, 'src_w': W, 'src_h': H}, open(a.out + '.track.json', 'w'))
print('face found', int(good.sum()), '/', N, '| clamped to edge', round(float(np.mean((x0 == 0) | (x0 == W - CW))), 3))
cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{OW}x{OH}', '-r', str(fps), '-i', '-']
cmd += (['-i', a.audio, '-map', '0:v', '-map', '1:a'] if a.audio else ['-i', a.src, '-map', '0:v', '-map', '1:a?'])
cmd += ['-vf', 'unsharp=5:5:0.3:5:5:0', '-c:v', 'libx264', '-crf', a.crf, '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '320k', '-shortest', a.out]
p = subprocess.Popen(cmd, stdin=subprocess.PIPE); cap = cv2.VideoCapture(a.src)
interp = cv2.INTER_AREA if OW <= CW else cv2.INTER_LANCZOS4
for j in range(N):
    ok, f = cap.read()
    if not ok:
        break
    p.stdin.write(cv2.resize(f[:, x0[j]:x0[j] + CW], (OW, OH), interpolation=interp).tobytes())
p.stdin.close(); p.wait(); print('wrote', a.out)
