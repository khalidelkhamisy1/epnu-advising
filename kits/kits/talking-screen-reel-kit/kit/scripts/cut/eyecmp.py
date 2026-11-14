"""Eye close-up sheet to choose face windows BY EYE (the eyelid metric alone misjudged what he calls "looking down").
python3 eyecmp.py edit.mp4 OUT.jpg 1,2,3,12.4,12.6,...   (always include a few hook frames as the "good" reference)
Keep a face window only where the eyes look like the approved hook: open, looking into the lens. Drop any blink / glance / head turn."""
import sys
import cv2, mediapipe as mp
from PIL import Image, ImageDraw
src, out, times = sys.argv[1], sys.argv[2], [float(x) for x in sys.argv[3].split(',')]
cap = cv2.VideoCapture(src); fps = cap.get(5)
fm = mp.solutions.face_mesh.FaceMesh(static_image_mode=True, max_num_faces=1, refine_landmarks=True)
tiles = []
for t in times:
    cap.set(cv2.CAP_PROP_POS_FRAMES, int(t * fps)); ok, f = cap.read()
    if not ok:
        continue
    H, W = f.shape[:2]; r = fm.process(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
    if not r.multi_face_landmarks:
        continue
    L = r.multi_face_landmarks[0].landmark
    cx = (L[33].x + L[263].x) / 2 * W; cy = (L[33].y + L[263].y) / 2 * H; d = abs(L[263].x - L[33].x) * W
    c = cv2.cvtColor(f[max(0, int(cy - d * .75)):int(cy + d * .95), max(0, int(cx - d * 1.1)):int(cx + d * 1.1)], cv2.COLOR_BGR2RGB)
    im = Image.fromarray(c).resize((300, 250)); dr = ImageDraw.Draw(im)
    dr.rectangle((0, 0, 70, 24), fill=(0, 0, 0)); dr.text((4, 4), f'{t:.2f}', fill=(255, 255, 0)); tiles.append(im)
cols = 8; rows = (len(tiles) + cols - 1) // cols
S = Image.new('RGB', (cols * 300, rows * 250))
for i, im in enumerate(tiles):
    S.paste(im, ((i % cols) * 300, (i // cols) * 250))
S.save(out); print(out, len(tiles), 'tiles')
