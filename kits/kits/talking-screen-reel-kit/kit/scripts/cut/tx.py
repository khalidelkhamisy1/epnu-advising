"""Word-level transcript of short windows (Whisper drifts on long files — check doubtful spots here).
python3 tx.py AUDIO_16k.wav 13.5-16.5 82.6-86.1 ...  [--prompt "expected text"]
Prints  [a-b] word(start-end) word(start-end) …  in the AUDIO's absolute seconds."""
import json, os, subprocess, sys, tempfile


def whisper_cmd():  # WHISPER_CMD = whisper-cli, or whisper_fw.py run by WHISPER_PY (a Python with faster-whisper)
    c = os.environ.get('WHISPER_CMD', 'whisper-cli')
    return [os.environ.get('WHISPER_PY', sys.executable), c] if c.endswith('.py') else [c]


M = os.path.expanduser(os.environ.get('WHISPER_MODEL', 'ggml-large-v3-turbo.bin'))
args = sys.argv[1:]; prompt = None
if '--prompt' in args:
    i = args.index('--prompt'); prompt = args[i + 1]; del args[i:i + 2]
src, wins = args[0], args[1:]
for w in wins:
    a, b = map(float, w.split('-')); t = tempfile.mkdtemp(); f = t + '/x.wav'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(a), '-to', str(b), '-i', src, '-ar', '16000', '-ac', '1', f], check=True)
    cmd = whisper_cmd() + ['-m', M, '-f', f, '-l', os.environ.get('WHISPER_LANG', 'auto'), '-np', '-ml', '1', '-sow', '-oj', '-of', t + '/o'] + (['--prompt', prompt] if prompt else [])
    subprocess.run(cmd, capture_output=True)
    d = json.load(open(t + '/o.json', encoding='utf-8'))
    print(f'[{w}]', ' '.join(f"{x['text'].strip()}({a + x['offsets']['from'] / 1000:.2f}-{a + x['offsets']['to'] / 1000:.2f})"
                            for x in d['transcription'] if x['text'].strip()))
