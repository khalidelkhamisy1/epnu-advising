"""Measure a colour in a rendered frame against a target (CODE-FILM-METHOD rule 8). Stdlib + ffmpeg on PATH.
python probe.py <frame.png> --box x,y,w,h --target RRGGBB [--tol 12]     exit 1 when off target
python probe.py --selftest
Prints the median colour of the box. tol = largest allowed channel difference; the box should sit on the lit surface."""
import argparse, statistics, subprocess, sys, tempfile
from pathlib import Path


def median(img, box):
    x, y, w, h = box
    if not Path(img).exists():
        sys.exit(f'no such frame: {img}')  # a missing file must never read as an off-target colour
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(img), '-vf', f'crop={w}:{h}:{x}:{y}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         capture_output=True, check=True).stdout
    return tuple(int(statistics.median(raw[c::3])) for c in range(3))


def hex_rgb(s):
    s = s.lstrip('#')
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def verdict(got, target, tol):
    off = max(abs(a - b) for a, b in zip(got, target))
    return off <= tol, off


def selftest():
    d = Path(tempfile.mkdtemp(prefix='probe_'))
    for name, colour in [('on', '336699'), ('off', '5a7a99')]:  # planted defect: same frame with a shifted colour
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'color=0x{colour}:s=32x32:d=0.04', '-frames:v', '1', str(d / f'{name}.png')], check=True)
    target = hex_rgb('336699')
    assert verdict(median(d / 'on.png', (4, 4, 16, 16)), target, 12)[0], 'on-target frame rejected'
    assert not verdict(median(d / 'off.png', (4, 4, 16, 16)), target, 12)[0], 'planted colour shift not caught'
    print('selftest ok: on-target passes, planted shift caught')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('img', nargs='?'); ap.add_argument('--box'); ap.add_argument('--target'); ap.add_argument('--tol', type=int, default=12)
    ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    got = median(a.img, tuple(int(v) for v in a.box.split(',')))
    ok, off = verdict(got, hex_rgb(a.target), a.tol)
    print(f"{'ok' if ok else 'OFF'} median #{bytes(got).hex().upper()} target #{a.target.lstrip('#').upper()} off by {off}")
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
