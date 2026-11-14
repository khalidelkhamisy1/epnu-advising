"""His approved voice = RAW: the mic audio of each kept segment exactly as recorded, only 15–20 ms fades at the cuts (no HP / loudnorm / gain / isolation / EQ).
python3 natural_voice.py cuts.json OUT.wav                 (cuts.json from silence_cut.py; uses each segment's `video` as the audio source)
python3 natural_voice.py cuts.json OUT.wav --hp-loudnorm   (old v4 chain: + HP 70 Hz + two-pass loudnorm −14; only as an A/B if he asks)
Then put it on the reframed A-roll:  ffmpeg -i aroll.mp4 -i OUT.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -shortest assets/aroll.mp4"""
import json, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
cuts, out = sys.argv[1:3]
segs = json.load(open(cuts))['segments']
vids = sorted({s['video'] for s in segs}); vi = {v: i for i, v in enumerate(vids)}
inp = sum([['-i', v] for v in vids], []); parts, lab = [], ''
for k, s in enumerate(segs):
    d = s['srcEnd'] - s['srcStart']
    parts.append(f"[{vi[s['video']]}:a]aformat=channel_layouts=mono,aresample=48000,atrim=start={s['srcStart']}:end={s['srcEnd']},asetpts=PTS-STARTPTS,"
                 f"afade=t=in:d=0.015,afade=t=out:st={d - 0.02:.3f}:d=0.02[a{k}]"); lab += f'[a{k}]'
parts.append(f"{lab}concat=n={len(segs)}:v=0:a=1[o]")
chain = '--hp-loudnorm' in sys.argv[3:]
raw = out + '.raw.wav' if chain else out
subprocess.run(['ffmpeg', '-v', 'error', '-y', *inp, '-filter_complex', ';'.join(parts), '-map', '[o]', '-c:a', 'pcm_s16le', raw], check=True)
if chain:
    subprocess.run([sys.executable, os.path.join(HERE, 'voicechain.py'), raw, out, 'highpass=f=70', '-14'], check=True)
    os.remove(raw)
