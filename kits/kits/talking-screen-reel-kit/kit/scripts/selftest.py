"""Self-test of the kit's scripts on generated media (no real take or recording needed).
python scripts/selftest.py          (run it with the Python that has numpy/scipy/opencv/mediapipe/Pillow)
Env: WHISPER_PY (a Python with faster-whisper) adds the whisper_fw flag test; OCR uses ocr_win.ps1 on Windows,
ocr.swift on macOS. Prints one line per check and exits 1 if any check fails. Face scripts (gaze, reframe,
facecmp, lookdown) need a real face: only their model load is checked here - run them on the pilot take."""
import json, os, subprocess, sys, tempfile, wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENV = dict(os.environ, PYTHONUTF8='1')  # Arabic text in JSON and console output on Windows
results = []


def check(name, fn):
    try:
        note = fn()
        results.append(('ok', name, note or ''))
    except Exception as e:  # report every failure, keep testing the rest
        results.append(('FAIL', name, f'{type(e).__name__}: {e}'.strip()[:300]))


def run(args, cwd=None):
    r = subprocess.run(args, cwd=cwd, env=ENV, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode:
        raise RuntimeError((r.stderr or r.stdout).strip()[-300:])
    return r.stdout


def py(script, *args, cwd=None):
    return run([sys.executable, str(HERE / script), *map(str, args)], cwd=cwd)


T = Path(tempfile.mkdtemp(prefix='reel_selftest_'))


def make_voice():  # 3 tone bursts (speech stand-ins) separated by silences, 16 kHz mono
    import numpy as np
    sr = 16000; parts = []
    for dur, on in [(.5, 0), (1.0, 1), (.8, 0), (1.2, 1), (.8, 0), (.9, 1), (.5, 0)]:
        t = np.arange(int(sr * dur)) / sr
        parts.append(.3 * np.sin(2 * np.pi * 220 * t) * on + np.random.default_rng(1).normal(0, 1e-4, len(t)))
    x = (np.concatenate(parts) * 32767).astype('int16')
    with wave.open(str(T / 'v.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(x.tobytes())
    run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=gray:s=320x240:d=5.7:r=30', '-i', str(T / 'v.wav'),
         '-shortest', '-c:v', 'libx264', '-c:a', 'aac', '-pix_fmt', 'yuv420p', str(T / 'v.mp4')])


def t_silence_cut():
    make_voice()
    py('cut/silence_cut.py', 'plan', '--clip', T / 'v.mp4', T / 'v.wav', '--out', T / 'cuts.json')
    n = len(json.load(open(T / 'cuts.json', encoding='utf-8'))['segments'])
    assert n == 3, f'expected 3 speech runs, got {n}'
    return '3 speech runs found'


def t_levels():
    out = py('cut/levels.py', T / 'cuts.json')
    assert out.strip(), 'no output'


def t_screen():  # two "screens" with text -> a recording -> states + OCR boxes
    from PIL import Image, ImageDraw, ImageFont
    try:
        font = ImageFont.truetype('arial.ttf' if os.name == 'nt' else 'Arial.ttf', 48)
    except OSError:
        font = ImageFont.load_default(size=48)
    for i, txt in enumerate(['Settings', 'Total 1200']):
        im = Image.new('RGB', (1280, 720), (235, 240, 250) if i else 'white'); d = ImageDraw.Draw(im)  # a page switch
        d.rectangle((0, 0, 1280, 260 if i else 90), fill=(30, 60, 160) if i else (20, 120, 60))
        d.text((120, 300), txt, fill='black', font=font); im.save(T / f's{i}.png')
    run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-t', '2', '-i', str(T / 's0.png'), '-loop', '1', '-t', '2', '-i', str(T / 's1.png'),
         '-filter_complex', '[0][1]concat=n=2:v=1,fps=30,format=yuv420p', '-c:v', 'libx264', str(T / 'rec.mp4')])
    py('screen/index_screen.py', T / 'rec.mp4', '--out', T / 'screen')
    idx = json.load(open(T / 'screen' / 'index.json', encoding='utf-8'))
    texts = [i['s'] for f in idx['frames'] for i in f['items']]
    assert len(idx['states']) == 2, f"expected 2 states, got {len(idx['states'])}"
    assert any('Settings' in s for s in texts), f'OCR missed "Settings": {texts}'
    return f"2 states, OCR: {sorted(set(texts))}"


def t_match():
    (T / 'words.txt').write_text('0.5 now\n0.8 click\n1.1 settings\n2.6 here\n2.9 the\n3.2 total\n', encoding='utf-8')
    py('screen/match_beats.py', T / 'words.txt', T / 'screen' / 'index.json', T / 'beats.json',
       '--lexicon', HERE.parent.parent / 'templates' / 'lexicon.json')
    b = json.load(open(T / 'beats.json', encoding='utf-8'))
    assert b[0]['action'] == 'click' and b[0]['box'], b[0]
    return f"beat 1 = {b[0]['action']} on {b[0]['matched']}"


def t_beats_to_ts():
    (T / 'job' / 'src' / 'data').mkdir(parents=True, exist_ok=True)  # a project made by new_project.sh
    py('screen/beats_to_ts.py', T / 'beats.json', T / 'screen' / 'index.json', cwd=T / 'job')
    ts = (T / 'job' / 'src' / 'data' / 'beats.ts')
    assert ts.exists() and 'click' in ts.read_text(encoding='utf-8'), 'beats.ts not written'


def t_scrub():
    (T / 'forbidden.txt').write_text('Lena Brooks\n', encoding='utf-8')
    (T / 'ok.ts').write_text('const n = "Sam Carter";\n', encoding='utf-8')
    (T / 'bad.ts').write_text('const n = "lena  brooks";\n', encoding='utf-8')
    py('scrub_check.py', T / 'forbidden.txt', T / 'ok.ts')
    try:
        py('scrub_check.py', T / 'forbidden.txt', T / 'bad.ts')
    except RuntimeError:
        return 'clean file passes, leak caught'
    raise AssertionError('leak not caught')


def t_reel_check():
    return py('reel_check.py', '--selftest').strip()


def t_faces():
    import numpy as np, mediapipe as mp
    mp.solutions.face_mesh.FaceMesh(static_image_mode=True).process(np.zeros((240, 320, 3), np.uint8))
    mp.solutions.face_detection.FaceDetection(model_selection=1).process(np.zeros((240, 320, 3), np.uint8))
    return 'models load; full check needs a real take'


def t_whisper():
    wpy = os.environ.get('WHISPER_PY')
    if not wpy:
        return 'skipped (set WHISPER_PY)'
    return run([wpy, str(HERE / 'whisper_fw.py'), '--selftest']).strip()


def t_ocr():
    if os.name != 'nt':
        return 'skipped (ocr.swift is checked by t_screen on macOS)'
    return run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', str(HERE / 'screen' / 'ocr_win.ps1'), '-SelfTest']).strip()


def t_film():  # render.mjs needs CHROME and is run on its own
    return ' | '.join(py(f'../film/{s}.py', '--selftest').strip() for s in ['film_check', 'probe', 'synth'])


for name, fn in [('ocr engine', t_ocr), ('whisper shim', t_whisper), ('silence_cut plan', t_silence_cut),
                 ('levels', t_levels), ('index_screen + OCR', t_screen), ('match_beats', t_match),
                 ('beats_to_ts', t_beats_to_ts), ('scrub_check', t_scrub), ('reel_check', t_reel_check),
                 ('face models', t_faces), ('code film checks', t_film)]:
    check(name, fn)
for status, name, note in results:
    print(f'{status:4} {name:20} {note}')
print('work dir:', T)
sys.exit(1 if any(s == 'FAIL' for s, _, _ in results) else 0)
