"""Pre-render and pre-delivery gate for one reel project (REEL-METHOD rules 11 and 12). Stdlib only.
python scripts/reel_check.py                 run in the reel project: claims, blocked words, assets, label length
python scripts/reel_check.py --times         print the review-still times for stills.mjs (beats, triggers, transitions)
python scripts/reel_check.py --deliver       also: the render exists and JOB.md's review report has no <...> left
python scripts/reel_check.py --selftest

On-screen text = beat labels (refs/beats.json) + every `text|title|label|cta|ctaSub = "..."` / `: "..."` in src/.
ponytail: regex over source, not a render; a string built at runtime is not seen - read the stills for those.
- Claims: an on-screen string with a digit must appear in refs/claims.txt (`claim | source`, one per line) or be
  said by the speaker (its numbers appear in refs/words.txt).
- Blocked: refs/blocked.txt (one word per line, or `re:<regex>`) + DEFAULT_BLOCKED, matched case-insensitively.
- Labels longer than --max-label characters are flagged (they wrap in a reel)."""
import argparse, json, os, re, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scrub_check import norm  # same digit / letter normalisation as the data-scrub gate

DEFAULT_BLOCKED = ['TBD', '[unverified]', 'lorem', 'TODO', 'XXX']
TEXT_RE = re.compile(r'\b(?:text|title|label|cta|ctaSub)\s*[=:]\s*"([^"]+)"')


def onscreen(job):
    out = []
    beats = job / 'refs' / 'beats.json'
    if beats.exists():
        out += [(f'beats.json #{i}', b['label']) for i, b in enumerate(json.loads(beats.read_text(encoding='utf-8'))) if b.get('label')]
    for f in sorted(p for p in (job / 'src').rglob('*') if p.suffix in ('.ts', '.tsx', '.js')):
        if f.name == 'beats.ts':  # generated from beats.json, already read
            continue
        for n, line in enumerate(f.read_text(encoding='utf-8').splitlines(), 1):
            out += [(f'{f.relative_to(job).as_posix()}:{n}', m) for m in TEXT_RE.findall(line)]
    return out


def lines(p):
    return [l.strip() for l in p.read_text(encoding='utf-8').splitlines() if l.strip() and not l.startswith('#')] if p.exists() else []


def text_errs(job, max_label=28):  # also the on-screen check of a code film (kit/film/film_check.py)
    errs, refs = [], job / 'refs'
    claims = [norm(l.split('|')[0]) for l in lines(refs / 'claims.txt')]
    spoken = norm(' '.join(l.split(' ', 1)[-1] for l in lines(refs / 'words.txt')))
    spoken_nums = set(re.findall(r'\d+', spoken))
    blocked = DEFAULT_BLOCKED + lines(refs / 'blocked.txt')
    for where, s in onscreen(job):
        n = norm(s)
        nums = re.findall(r'\d+', n)
        if nums and not any(c and (c in n or n in c) for c in claims) and not set(nums) <= spoken_nums:
            errs.append(f'claim   {where}: "{s}" has a number that is neither in refs/claims.txt nor said')
        for w in blocked:
            if re.search(w[3:], s, re.I) if w.startswith('re:') else w.lower() in s.lower():
                errs.append(f'blocked {where}: "{s}" contains "{w}"')
        if where.startswith('beats.json') and len(s) > max_label:
            errs.append(f'label   {where}: "{s}" is {len(s)} chars (> {max_label}, wraps)')
    return errs


def check(job, max_label=28, deliver=False, job_md=None):
    errs = text_errs(job, max_label)
    for p in ['public/face.mp4', 'public/voice.wav']:
        if not (job / p).exists():
            errs.append(f'asset   {p} missing')
    beats_ts = job / 'src' / 'data' / 'beats.ts'
    if beats_ts.exists():
        for ref in re.findall(r'"((?:screen)/[^"]+\.(?:mp4|jpg))"', beats_ts.read_text(encoding='utf-8')):
            if not (job / 'public' / ref).exists():
                errs.append(f'asset   public/{ref} missing (run beats_to_ts.py)')
    if deliver:
        if not list((job / 'out').glob('*.mp4')):
            errs.append('deliver no render in out/')
        md = Path(job_md) if job_md else job.parent / 'JOB.md'
        if not md.exists():
            errs.append(f'deliver {md} missing')
        else:
            report = md.read_text(encoding='utf-8').split('## Review report', 1)
            left = re.findall(r'<[^>\n]+>', report[1]) if len(report) == 2 else ['the whole section']
            if left:
                errs.append(f'deliver review report in {md.name} still has {len(left)} blank(s): {left[:4]}')
    return errs


def review_times(job):
    face = (job / 'src' / 'data' / 'face.ts').read_text(encoding='utf-8')
    intro = float(re.search(r'INTRO_END\s*=\s*([\d.]+)', face).group(1))
    hide = [float(x) for x in re.findall(r'[\d.]+', re.search(r'HIDE[^=]*=\s*(\[.*?\]);', face, re.S).group(1))]
    t = {0.5, intro - .3, intro + .3} | {h + d for h in hide for d in (-.2, .2)}
    for b in json.loads((job / 'refs' / 'beats.json').read_text(encoding='utf-8')):
        t |= {b['t0'] + .4, b.get('at', b['t0'] + .5) + .3, b['t1'] - .15, b['t1'] + .15}  # before/after each cut
    return sorted(round(x, 2) for x in t if x >= 0)


def selftest():
    job = Path(tempfile.mkdtemp()) / 'reel'
    for d in ['refs', 'src/data', 'src/scenes', 'public/screen', 'out']:
        (job / d).mkdir(parents=True)
    (job / 'src/data/face.ts').write_text('export const INTRO_END = 4.9;\nexport const HIDE: [number, number][] = [[8, 9]];\n', encoding='utf-8')
    (job / 'refs/beats.json').write_text(json.dumps([{'t0': 5, 't1': 7, 'label': 'Open settings'}, {'t0': 7, 't1': 9, 'at': 7.6, 'label': '120 users'}]), encoding='utf-8')
    (job / 'src/scenes/Outro.tsx').write_text('<Callout text="Save 40% today" />\n<Chip title="Step 2" />\n', encoding='utf-8')
    (job / 'refs/words.txt').write_text('7.0 we\n7.3 have\n7.6 120\n7.9 users\n', encoding='utf-8')
    errs = check(job)
    assert any('Save 40%' in e for e in errs), errs              # unsourced number caught
    assert not any('120 users' in e for e in errs), errs          # said by the speaker
    assert any('Step 2' in e for e in errs), errs                  # numbers need a source even if harmless
    assert any('face.mp4' in e for e in errs), errs
    (job / 'refs/claims.txt').write_text('Save 40% today | price sheet 2026\nStep 2 | ui label\n', encoding='utf-8')
    (job / 'refs/blocked.txt').write_text('internal-code\nre:\\bQ[0-9]X\\b\n', encoding='utf-8')
    (job / 'src/scenes/Code.tsx').write_text('<Chip title="Plan Q7X" />\n', encoding='utf-8')
    assert any('Q7X' in e and 'blocked' in e for e in check(job)), check(job)
    (job / 'src/scenes/Code.tsx').unlink()
    (job / 'src/data/fake.ts').write_text('export const B = { cta: "Book now internal-code" };\n', encoding='utf-8')
    for p in ['public/face.mp4', 'public/voice.wav', 'out/r.mp4']:
        (job / p).write_bytes(b'')
    errs = check(job)
    assert errs == ['blocked src/data/fake.ts:1: "Book now internal-code" contains "internal-code"'], errs
    (job / 'src/data/fake.ts').write_text('export const B = { cta: "Book now" };\n', encoding='utf-8')
    (job.parent / 'JOB.md').write_text('## Review report\n- Timestamps inspected: <list>\n', encoding='utf-8')
    assert check(job) == [] and any('blank' in e for e in check(job, deliver=True))
    assert review_times(job)[:3] == [0.5, 4.6, 5.2], review_times(job)
    print('reel_check selftest ok')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--job', default='.'); ap.add_argument('--max-label', type=int, default=28)
    ap.add_argument('--deliver', action='store_true'); ap.add_argument('--job-md')
    ap.add_argument('--times', action='store_true'); ap.add_argument('--selftest', action='store_true')
    a = ap.parse_args()
    if a.selftest:
        selftest(); sys.exit(0)
    job = Path(a.job).resolve()
    if a.times:
        print(' '.join(map(str, review_times(job)))); sys.exit(0)
    errs = check(job, a.max_label, a.deliver, a.job_md)
    for e in errs:
        print(e)
    print(f'{len(errs)} finding(s)' if errs else 'reel_check ok')
    sys.exit(1 if errs else 0)
