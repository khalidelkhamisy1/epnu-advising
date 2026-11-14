"""Energy map (40 ms steps) to place a cut exactly in a dip:  python3 energy.py AUDIO.wav START END
Values in dBFS; −180 = exact digital silence (macOS Voice Isolation gate)."""
import sys, wave
import numpy as np
w = wave.open(sys.argv[1]); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
if w.getnchannels() > 1: x = x.reshape(-1, w.getnchannels()).mean(1)
a, b = map(float, sys.argv[2:4]); h = int(sr * .04)
print(' '.join(f"{t:.2f}:{20 * np.log10(np.sqrt(np.mean(x[int(t * sr):int(t * sr) + h] ** 2)) + 1e-9):.0f}" for t in np.arange(a, b, .04)))
