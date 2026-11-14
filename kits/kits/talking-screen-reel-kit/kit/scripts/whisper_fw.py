"""whisper-cli stand-in built on faster-whisper, for machines without whisper.cpp (e.g. Windows).
Covers only the flags this kit uses:
  -m MODEL   faster-whisper name or folder (medium, large-v3-turbo ...); a whisper.cpp ggml-*.bin name is mapped
             to its faster-whisper name ("ggml-large-v3-turbo.bin" -> "large-v3-turbo")
  -f WAV  -l LANG (auto = detect)  -t THREADS  --prompt TEXT
  -ml 1 -sow   one entry per word (else one per segment)
  -oj / -ojf   write OF.json   {"transcription":[{"text", "offsets":{"from","to"}}]}  (ms)
  -osrt        write OF.srt    -of OF   output prefix
  -nt          stdout without timestamps   -np  ignored (quiet is the default)
Stdout = the segments as whisper-cli prints them ("[hh:mm:ss.mmm --> hh:mm:ss.mmm]  text").
Use: set WHISPER_CMD to "<python with faster-whisper> <kit>/kit/scripts/whisper_fw.py".
Self-test: python whisper_fw.py --selftest   (flag parsing; with --selftest-audio WAV WORD it also transcribes)."""
import argparse, json, os, re, sys


def parse(argv):
    ap = argparse.ArgumentParser(add_help=False)
    ap.add_argument('-m', default=os.environ.get('WHISPER_MODEL', 'medium'))
    ap.add_argument('-f'); ap.add_argument('-l', default='auto'); ap.add_argument('-t', type=int, default=4)
    ap.add_argument('-of'); ap.add_argument('--prompt')
    ap.add_argument('-ml', type=int, default=0)
    for flag in ('-sow', '-oj', '-ojf', '-osrt', '-nt', '-np'):
        ap.add_argument(flag, action='store_true')
    a = ap.parse_args(argv)
    m = re.fullmatch(r'(?:.*[\\/])?ggml-(.+?)(?:-q\d.*)?\.bin', a.m)
    a.model = m.group(1) if m else a.m
    a.lang = None if a.l in ('auto', '') else a.l
    return a


def ts(sec, sep='.'):
    ms = int(round(sec * 1000))
    return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}{sep}{ms % 1000:03d}'


def run(a):
    from faster_whisper import WhisperModel  # ponytail: imported here so --selftest runs without the package
    model = WhisperModel(a.model, device='cpu', compute_type='int8', cpu_threads=a.t)
    segs, _ = model.transcribe(a.f, language=a.lang, initial_prompt=a.prompt, beam_size=5,
                               word_timestamps=a.ml == 1, condition_on_previous_text=False)
    segs = list(segs)
    out = sys.stdout
    out.reconfigure(encoding='utf-8')
    for s in segs:
        out.write(s.text.strip() + '\n' if a.nt else f'[{ts(s.start)} --> {ts(s.end)}]  {s.text.strip()}\n')
    if a.of and (a.oj or a.ojf):
        items = ([{'text': w.word, 'offsets': {'from': int(w.start * 1000), 'to': int(w.end * 1000)}}
                  for s in segs for w in (s.words or [])] if a.ml == 1 else
                 [{'text': s.text, 'offsets': {'from': int(s.start * 1000), 'to': int(s.end * 1000)}} for s in segs])
        with open(a.of + '.json', 'w', encoding='utf-8') as fh:
            json.dump({'transcription': items}, fh, ensure_ascii=False, indent=1)
    if a.of and a.osrt:
        with open(a.of + '.srt', 'w', encoding='utf-8') as fh:
            for i, s in enumerate(segs, 1):
                fh.write(f'{i}\n{ts(s.start, ",")} --> {ts(s.end, ",")}\n{s.text.strip()}\n\n')
    return segs


def selftest(argv):
    a = parse(['-m', 'models/ggml-large-v3-turbo.bin', '-f', 'x.wav', '-l', 'auto', '-ml', '1', '-sow', '-oj', '-of', 'o'])
    assert a.model == 'large-v3-turbo' and a.lang is None and a.ml == 1 and a.oj, vars(a)
    assert parse(['-m', 'medium', '-l', 'en']).model == 'medium' and parse(['-l', 'en']).lang == 'en'
    assert ts(3725.5) == '01:02:05.500' and ts(1.25, ',') == '00:00:01,250'
    if '--selftest-audio' in argv:  # real transcription of a WAV that says WORD
        i = argv.index('--selftest-audio'); wav, word = argv[i + 1], argv[i + 2].lower()
        import tempfile
        of = os.path.join(tempfile.mkdtemp(), 'o')
        run(parse(['-f', wav, '-ml', '1', '-sow', '-oj', '-of', of, '-l', os.environ.get('WHISPER_LANG', 'auto')]))
        words = [x['text'].strip().lower().strip('.,!?') for x in json.load(open(of + '.json', encoding='utf-8'))['transcription']]
        assert word in words, words
        print('audio ok:', words)
    print('whisper_fw selftest ok')


if __name__ == '__main__':
    if '--selftest' in sys.argv:
        selftest(sys.argv)
    else:
        run(parse(sys.argv[1:]))
