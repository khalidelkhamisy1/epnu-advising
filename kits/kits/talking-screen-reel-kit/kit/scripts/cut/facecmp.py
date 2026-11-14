"""FULL-FACE close-up sheet (head + shoulders) to judge gaze — use it AFTER eyecmp.py: the eye strip alone missed lowered lids /
a slight downward gaze while he leans in (he flagged 3 such windows in the Google/Bard reel).
python3 facecmp.py edit.mp4 OUT.jpg 0.5,1.5,<window times every 0.25 s>   (first tiles = hook frames as the reference)
Keep a window only where the eyes are WIDE and into the lens like the hook."""
import sys,cv2,mediapipe as mp
from PIL import Image,ImageDraw
src,out,times=sys.argv[1],sys.argv[2],[float(x) for x in sys.argv[3].split(',')]
cap=cv2.VideoCapture(src);fps=cap.get(5)
det=mp.solutions.face_detection.FaceDetection(model_selection=1,min_detection_confidence=.5)
tiles=[]
for t in times:
    cap.set(cv2.CAP_PROP_POS_FRAMES,int(t*fps));ok,f=cap.read()
    if not ok: continue
    H,W=f.shape[:2];r=det.process(cv2.cvtColor(f,cv2.COLOR_BGR2RGB))
    if r.detections:
        b=r.detections[0].location_data.relative_bounding_box;cx=(b.xmin+b.width/2)*W;cy=(b.ymin+b.height/2)*H;s=b.width*W*1.25
    else: cx,cy,s=W/2,H/2,400
    c=cv2.cvtColor(f[max(0,int(cy-s*.75)):int(cy+s*.75),max(0,int(cx-s*.6)):int(cx+s*.6)],cv2.COLOR_BGR2RGB)
    im=Image.fromarray(c).resize((240,300));d=ImageDraw.Draw(im);d.rectangle((0,0,60,20),fill=(0,0,0));d.text((3,3),f'{t:.2f}',fill=(255,255,0));tiles.append(im)
cols=10;rows=(len(tiles)+cols-1)//cols;S=Image.new('RGB',(cols*240,rows*300))
for i,im in enumerate(tiles): S.paste(im,((i%cols)*240,(i//cols)*300))
S.save(out);print(out,len(tiles))
