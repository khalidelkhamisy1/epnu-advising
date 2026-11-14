"""MATCH WHAT IS SAID TO WHAT IS ON SCREEN → a beat plan the agent then checks and edits.
python3 match_beats.py refs/words.txt refs/screen/index.json refs/beats_auto.json [--intro 4.9] [--gap .45]
1) words.txt ("12.42 word" per line, times of the speaker's CUT voice) → sentences (pause ≥ --gap s or > 14 words)
2) every OCR box is scored against each sentence: normalised Arabic/English token overlap + fuzzy match + a small
   spoken→screen dictionary (refs/lexicon.json "terms") — extend it for the product
3) Viterbi over sentences: the chosen screen moments should move FORWARD through the recording (a jump back costs)
4) action guess from the verbs of the sentence (click / type / highlight / compare / steps / upload / export / delete
   / number / scroll / general) — see references/speech-to-motion.md
Writes refs/beats_auto.json + refs/beats_review.md (one line per beat: time, sentence, screen moment, matched words,
confidence). LOW confidence or "general" beats must be decided by looking at the sheets — never guess a region."""
import argparse, difflib, json, re

ap = argparse.ArgumentParser(); ap.add_argument('words'); ap.add_argument('index'); ap.add_argument('out')
ap.add_argument('--intro', type=float, default=0.0, help='speech before this time = his full-face opening, no screen')
ap.add_argument('--gap', type=float, default=.45)
ap.add_argument('--lexicon', default='refs/lexicon.json', help='stop words, terms, verb roots')
a = ap.parse_args()

DIAC = re.compile('[\u064b-\u0652\u0640]')  # Arabic diacritics + tatweel
def norm(s):
    s = DIAC.sub('', s.lower())
    s = re.sub('[\u0625\u0623\u0622\u0627]', '\u0627', s)  # alef forms
    s = s.translate(str.maketrans('\u0649\u0629\u0624\u0626', '\u064a\u0647\u0648\u064a'))
    return re.sub(r'[^\w\s]', ' ', s)
# the speaker's language: stop words, spoken -> on-screen terms, verb roots -> motion (first match wins).
# Built at install from templates/lexicon.json (see START-HERE); verb roots match inside words.
LEX = json.load(open(a.lexicon, encoding='utf8'))
STOP = set(norm(LEX['stop']).split())
TERMS = {norm(k).strip(): v for k, v in LEX['terms'].items()}
ACTIONS = [tuple(x) for x in LEX['actions']]
ARTICLE = LEX.get('article', '')  # a prefix article stripped as a second token (e.g. a definite article)
words = []
for line in open(a.words, encoding='utf8'):
    p = line.strip().split(' ', 1)
    if len(p) == 2:
        words.append((float(p[0]), p[1]))
sents, cur = [], []
for i, (t, w) in enumerate(words):
    if cur and (t - cur[-1][0] > a.gap + .25 or len(cur) >= 14):
        sents.append(cur); cur = []
    cur.append((t, w))
if cur:
    sents.append(cur)
idx = json.load(open(a.index)); frames = idx['frames']
order = sorted(range(len(frames)), key=lambda i: (frames[i]['rec'], frames[i]['t']))


def toks(s):
    out = []
    for w in norm(s).split():
        out.append(TERMS.get(w, w))
        if ARTICLE and w.startswith(ARTICLE) and len(w) > len(ARTICLE) + 1:
            out.append(TERMS.get(w[len(ARTICLE):], w[len(ARTICLE):]))
    return [w for w in out if w not in STOP and len(w) > 1]


def score(st, item):
    it = toks(item['s'])
    if not it:
        return 0
    hit = sum(1 for w in it if any(w == x or (len(w) > 3 and difflib.SequenceMatcher(None, w, x).ratio() > .82) for x in st))
    return hit / len(it) * min(1, hit / 1.5)


plans = []
for s in sents:
    text = ' '.join(w for _, w in s); st = toks(text)
    cand = []
    for fi in order:
        best = max(((score(st, it), it) for it in frames[fi]['items']), key=lambda x: x[0], default=(0, None))
        hits = [it for it in frames[fi]['items'] if score(st, it) > .34]
        cand.append((best[0] + .05 * len(hits), fi, hits))
    plans.append((s, text, st, cand))
# Viterbi: forward through the recording; jumping back costs 0.6
N = len(order); INF = -1e9
dp = [[INF] * N for _ in plans]; bp = [[0] * N for _ in plans]
for k, (_, _, _, cand) in enumerate(plans):
    best_prev, best_j = INF, 0
    for j in range(N):
        sc = cand[j][0]
        if k == 0:
            dp[k][j] = sc; continue
        if dp[k - 1][j] > best_prev:
            best_prev, best_j = dp[k - 1][j], j                  # running max over prev ≤ j (forward moves)
        back = max(dp[k - 1]) - .6
        if best_prev >= back:
            dp[k][j], bp[k][j] = best_prev + sc, best_j
        else:
            dp[k][j], bp[k][j] = back + sc, dp[k - 1].index(max(dp[k - 1]))
j = dp[-1].index(max(dp[-1])) if plans else 0
pick = [0] * len(plans)
for k in range(len(plans) - 1, -1, -1):
    pick[k] = j; j = bp[k][j]
beats, md = [], ['| # | time | said | screen (rec t) | matched on screen | action | conf |', '|---|---|---|---|---|---|---|']
for k, (s, text, st, cand) in enumerate(plans):
    t0, t1 = s[0][0], s[-1][0] + .4
    if t1 <= a.intro:
        continue
    sc, fi, hits = cand[pick[k]]; f = frames[order[fi]] if order else None
    nt = norm(text)
    tw = nt.split()
    act = next((n for n, keys in ACTIONS if any((norm(x) in w if len(norm(x)) >= 3 else norm(x) == w) for x in keys.split() for w in tw)), 'general')
    box = None
    if hits:
        xs = [h['box'][0] for h in hits]; ys = [h['box'][1] for h in hits]
        x2 = [h['box'][0] + h['box'][2] for h in hits]; y2 = [h['box'][1] + h['box'][3] for h in hits]
        box = [min(xs), min(ys), max(x2) - min(xs), max(y2) - min(ys)]
    conf = 'high' if sc >= .8 else 'mid' if sc >= .4 else 'LOW'
    beats.append({'t0': round(max(t0, a.intro), 2), 't1': round(t1, 2), 'said': text, 'rec': f['rec'] if f else 0,
                  'src_t': f['t'] if f else 0, 'state': f['state'] if f else 0, 'box': box,
                  'matched': [h['s'] for h in hits][:4], 'action': act, 'conf': conf})
    md.append(f"| {len(beats)} | {t0:.2f}–{t1:.2f} | {text} | r{beats[-1]['rec']} {beats[-1]['src_t']:.1f}s S{beats[-1]['state']} | "
              f"{' / '.join(beats[-1]['matched']) or '—'} | {act} | {conf} |")
json.dump(beats, open(a.out, 'w'), ensure_ascii=False, indent=1)
open(a.out.replace('.json', '') + '_review.md', 'w').write('\n'.join(md) + '\n')
print(len(beats), 'beats ->', a.out, '| LOW:', sum(b['conf'] == 'LOW' for b in beats), '| review:', a.out.replace('.json', '') + '_review.md')
