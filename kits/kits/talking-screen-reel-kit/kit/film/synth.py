"""Synthesize a film's sound from film.json, on the picture's clock (CODE-FILM-METHOD rule 9). Stdlib only.
python synth.py <job> <out.wav>      film.json events: {"t": 1.0, "name": "landing", "sound": true, "kind": "tick|thud|tone"}
python synth.py --selftest
Same film.json + same seed = the same file. A job with richer sound replaces this file and keeps the rule."""
import hashlib, json, math, random, sys, tempfile, wave
from array import array
from pathlib import Path

SR = 48000
KINDS = {'tick': (1800, .03, .5), 'thud': (90, .22, .9), 'tone': (440, .35, .4)}  # hz, seconds, level


def render(film):
    rng = random.Random(film.get('seed', 1))
    x = [0.0] * int(film['dur'] * SR)
    for e in (e for e in film.get('events', []) if e.get('sound')):
        hz, dur, level = KINDS[e.get('kind', 'tick')]
        start = round(round(e['t'] * film['fps']) / film['fps'] * SR)  # snapped to its frame
        for i in range(int(dur * SR)):
            if start + i < len(x):
                t = i / SR
                x[start + i] += level * math.exp(-5 * t / dur) * (math.sin(2 * math.pi * hz * t) + .15 * rng.uniform(-1, 1))
    return array('h', (int(max(-1, min(1, v)) * 32000) for v in x))


def write(samples, path):
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(samples.tobytes())


def selftest():
    d = Path(tempfile.mkdtemp(prefix='synth_'))
    film = {'dur': 1, 'fps': 30, 'seed': 7, 'events': [{'t': .5, 'name': 'a', 'sound': True, 'kind': 'thud'}]}
    write(render(film), d / 'a.wav'); write(render(film), d / 'b.wav')
    same = hashlib.sha1((d / 'a.wav').read_bytes()).digest() == hashlib.sha1((d / 'b.wav').read_bytes()).digest()
    assert same, 'same seed gave a different file'
    print('selftest ok: same seed, same file')


if __name__ == '__main__':
    if sys.argv[1:] == ['--selftest']:
        selftest()
    else:
        write(render(json.loads((Path(sys.argv[1]) / 'film.json').read_text(encoding='utf-8'))), sys.argv[2])
        print(sys.argv[2])
