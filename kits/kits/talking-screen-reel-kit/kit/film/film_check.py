"""Static and delivered-file checks of one code film (CODE-FILM-METHOD rules 5, 9, 11). Stdlib + ffmpeg/ffprobe on PATH.
python film_check.py <job>                     lint the choreography: nothing that breaks renderAt(t)
python film_check.py <job> --mp4 out/x.mp4     also: frame count, size, audio stream, every sound event on its frame
python film_check.py --selftest
A line holding the word preview-only is skipped (the wall-clock preview loop, which capture never starts).
ponytail: regex lint; purity is proved by `render.mjs purity`, this only stops the common causes early."""
import argparse, array, json, re, subprocess, sys, tempfile, wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
from reel_check import text_errs

BANNED =[(r'Math\.random\s*\(', 'unseeded randomness'), (r'Date\.now\s*\(|new Date\s*\(', 'wall clock'),
          (r'performance\.now\s*\(', 'wall clock'), (r'set(Timeout|Interval)\s*\(', 'timer in the choreography'),
          (r'requestAnimationFrame\s*\(', 'frame loop outside the preview'),
          (r'@keyframes|\btransition\s*:|\banimation\s*:', 'CSS animation'),
          (r'gsap\.(to|from|fromTo)\s*\(', 'free-running tween; add it to a paused timeline')]


def lint(job):
    errs = text_errs(job) if (job / 'src').exists() else []  # on-screen claims and blocked words, same rule as a reel
    for f in sorted(p for p in job.rglob('*') if p.suffix in ('.html', '.js', '.css') and not {'node_modules', 'out'} & set(p.parts)):
        for n, line in enumerate(f.read_text(encoding='utf-8').splitlines(), 1):
            if 'preview-only' in line:
                continue
            errs += [f'{f.relative_to(job).as_posix()}:{n}: {why}' for rx, why in BANNED if re.search(rx, line)]
    return errs


def probe(mp4):
    r = subprocess.run(['ffprobe', '-v', 'error', '-count_packets', '-show_entries', 'stream=codec_type,width,height,avg_frame_rate,nb_read_packets',
                        '-of', 'json', str(mp4)], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)['streams']


def audio(mp4, sr=8000):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(mp4), '-map', '0:a:0', '-ac', '1', '-ar', str(sr), '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return array.array('h', raw)


def onset(x, t, reach, sr=8000):  # first sample above half the window's peak: the hit, as decoded from the file
    a, b = max(0, int((t - reach) * sr)), int((t + reach) * sr)
    win = [abs(v) for v in x[a:b]]
    peak = max(win, default=0)
    if peak < 300:
        return None
    return (a + next(i for i, v in enumerate(win) if v >= peak / 2)) / sr


def check_file(mp4, film):
    errs, streams = [], probe(mp4)
    v = next((s for s in streams if s['codec_type'] == 'video'), None)
    n = round(film['dur'] * film['fps'])
    if not v or int(v['nb_read_packets']) != n:
        errs.append(f"frames: expected {n}, got {v and v['nb_read_packets']}")
    if v and (v['width'], v['height']) != (film['w'], film['h']):
        errs.append(f"size: expected {film['w']}x{film['h']}, got {v['width']}x{v['height']}")
    hits = [e for e in film.get('events', []) if e.get('sound')]
    if hits and not any(s['codec_type'] == 'audio' for s in streams):
        return errs + ['no audio stream']
    if hits:
        log = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(mp4), '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'],
                             capture_output=True, text=True, encoding='utf-8', errors='replace').stderr
        got = float(re.findall(r'I: +(-?[\d.]+) LUFS', log)[-1])
        if 'loudness' in film and abs(got - film['loudness']) > 2:
            errs.append(f"loudness: expected {film['loudness']} LUFS, got {got}")
        x, frame = audio(mp4), 1 / film['fps']
        for e in hits:
            got = onset(x, e['t'], 2.5 * frame + .03)
            if got is None:
                errs.append(f"{e['name']} at {e['t']}: no sound found")
            elif not -frame <= got - e['t'] <= 2 * frame:  # never before its picture, and not a late echo of it
                errs.append(f"{e['name']} at {e['t']}: sound off by {(got - e['t']) * 1000:+.0f} ms")
    return errs


def selftest():
    d = Path(tempfile.mkdtemp(prefix='film_check_'))
    (d / 'src').mkdir()
    (d / 'src' / 'ok.js').write_text('const r = mulberry32(7);\nconst v = performance.now(); // preview-only\n', encoding='utf-8')
    assert not lint(d), lint(d)
    (d / 'src' / 'bad.js').write_text('x = Math.random();\n', encoding='utf-8')
    assert len(lint(d)) == 1 and 'unseeded' in lint(d)[0], lint(d)
    film = {'w': 64, 'h': 64, 'fps': 30, 'dur': 2, 'events': [{'t': 1.0, 'name': 'hit', 'sound': True}]}

    def clip(name, at):  # planted defect: the same clip with the hit late, then with one frame missing
        sr = 48000; x = array.array('h', [0] * (2 * sr))
        for i in range(int(at * sr), int((at + .02) * sr)):
            x[i] = 20000 if i % 40 < 20 else -20000
        with wave.open(str(d / f'{name}.wav'), 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(x.tobytes())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=black:s=64x64:r=30:d=2', '-i', str(d / f'{name}.wav'),
                        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-frames:v', '60', str(d / f'{name}.mp4')], check=True)
        return d / f'{name}.mp4'
    assert not check_file(clip('good', 1.0), film), check_file(d / 'good.mp4', film)
    late = check_file(clip('late', 1.1), film)
    assert late and 'hit' in late[0], late
    assert any('loudness' in e for e in check_file(d / 'good.mp4', dict(film, loudness=-5))), 'loudness not checked'
    short = dict(film, dur=2.1)
    assert any('frames' in e for e in check_file(d / 'good.mp4', short)), 'frame count not checked'
    print('selftest ok: lint, on-frame hit passes, planted late hit and frame count caught')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('job', nargs='?'); ap.add_argument('--mp4'); ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    job = Path(a.job)
    errs = lint(job)
    if a.mp4:
        errs += check_file(job / a.mp4, json.loads((job / 'film.json').read_text(encoding='utf-8')))
    print('\n'.join(errs) if errs else 'ok')
    sys.exit(1 if errs else 0)


if __name__ == '__main__':
    main()
