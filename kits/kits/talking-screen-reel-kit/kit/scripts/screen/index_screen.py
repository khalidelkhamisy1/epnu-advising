"""UNDERSTAND THE SCREEN RECORDING(S): states + every visible word with its box.
python3 index_screen.py rec1.mov [rec2.mov …] --out refs/screen [--step 0.5] [--diff 6.0]
→ refs/screen/frames/rN_TTTT.TT.jpg   key frames (state starts + every 2 s inside a state)
→ refs/screen/index.json              {"recs":[{file,w,h,dur}], "states":[{id,rec,t0,t1,key}], "frames":[{rec,t,state,img,items:[{s,c,box}]}]}
→ refs/screen/sheet_N.jpg             contact sheets with state numbers + times — READ THEM ALL
A new STATE starts when the picture changes a lot (page switch, modal, new screen); scrolling / typing stay in one state.
OCR = Apple Vision on macOS (ocr.swift), Windows.Media.Ocr on Windows (ocr_win.ps1; languages from OCR_LANGS or
every installed recognizer); boxes in source pixels."""
import argparse, json, os, subprocess, sys, tempfile
import cv2, numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser(); ap.add_argument('recs', nargs='+'); ap.add_argument('--out', default='refs/screen')
ap.add_argument('--step', type=float, default=.5); ap.add_argument('--diff', type=float, default=6.0)
a = ap.parse_args(); os.makedirs(a.out + '/frames', exist_ok=True)
recs, states, frames = [], [], []
for ri, path in enumerate(a.recs):
    cap = cv2.VideoCapture(path); fps = cap.get(5) or 30; n = int(cap.get(7)); W, H = int(cap.get(3)), int(cap.get(4))
    dur = n / fps; recs.append({'file': os.path.abspath(path), 'w': W, 'h': H, 'dur': round(dur, 3), 'fps': fps})
    prev, cur, last_key = None, None, -9
    for t in np.arange(0, dur - .05, a.step):
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(t * fps)); ok, f = cap.read()
        if not ok:
            break
        g = cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), (160, 90)).astype(np.float32)
        d = 999 if prev is None else float(np.mean(np.abs(g - prev)))
        prev = g
        new_state = d > a.diff and (cur is None or t - cur['t0'] >= .8)   # fast UI animation ≠ new screen
        if new_state:
            if cur:
                cur['t1'] = round(float(t), 2)
            cur = {'id': len(states), 'rec': ri, 't0': round(float(t), 2), 't1': round(dur, 2), 'key': round(float(t + min(.5, a.step)), 2)}
            states.append(cur)
        if new_state or t - last_key >= 2.0:
            img = f'{a.out}/frames/r{ri}_{t:07.2f}.jpg'
            cv2.imwrite(img, f, [cv2.IMWRITE_JPEG_QUALITY, 92]); last_key = t
            frames.append({'rec': ri, 't': round(float(t), 2), 'state': cur['id'], 'img': img})
lst = tempfile.mktemp(suffix='.txt'); ocr_out = tempfile.mktemp(suffix='.json')
open(lst, 'w', encoding='utf-8').write('\n'.join(os.path.abspath(f['img']) for f in frames))
if sys.platform == 'darwin':
    subprocess.run(['swift', os.path.join(HERE, 'ocr.swift'), lst, ocr_out], check=True)
else:  # ponytail: Windows only besides macOS; add a Linux engine (e.g. tesseract) here if ever needed
    subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', os.path.join(HERE, 'ocr_win.ps1'), lst, ocr_out], check=True)
byimg = {os.path.normcase(o['img']): o['items'] for o in json.load(open(ocr_out, encoding='utf-8'))}
for f in frames:
    f['items'] = [i for i in byimg.get(os.path.normcase(os.path.abspath(f['img'])), []) if i['c'] >= .3 and len(i['s'].strip()) > 1]
json.dump({'recs': recs, 'states': states, 'frames': frames}, open(a.out + '/index.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
# contact sheets (12 per sheet) — state id + time burned in, OCR boxes outlined
tiles = []
for f in frames:
    im = Image.open(f['img']).convert('RGB'); sx = 480 / im.width; im = im.resize((480, int(im.height * sx))); d = ImageDraw.Draw(im)
    for i in f['items']:
        x, y, w, h = [v * sx for v in i['box']]; d.rectangle((x, y, x + w, y + h), outline=(255, 60, 60), width=1)
    d.rectangle((0, 0, 150, 20), fill=(0, 0, 0)); d.text((4, 4), f"S{f['state']} r{f['rec']} {f['t']:.1f}s", fill=(255, 255, 0)); tiles.append(im)
for k in range(0, len(tiles), 12):
    ch = tiles[k:k + 12]; th = max(t.height for t in ch); S = Image.new('RGB', (480 * 3, th * ((len(ch) + 2) // 3)), (20, 20, 20))
    for i, t in enumerate(ch):
        S.paste(t, ((i % 3) * 480, (i // 3) * th))
    S.save(f'{a.out}/sheet_{k // 12}.jpg', quality=85)
print(len(recs), 'recording(s),', len(states), 'states,', len(frames), 'key frames,', sum(len(f['items']) for f in frames), 'text boxes ->', a.out)
