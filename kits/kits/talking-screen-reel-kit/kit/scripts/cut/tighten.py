"""Shorten the pauses between sentences of a cut take (rule 13): every silence over --min keeps --keep s (half on
each side); face and voice are cut together on frame edges. Never speeds the voice.

  python tighten.py face.mp4 voice.wav OUT_DIR [--keep 0.25] [--min 0.30] [--db -35]

Writes OUT_DIR/face.mp4, OUT_DIR/voice.wav and OUT_DIR/tighten_map.json ({"cuts": [[a, b], ...]} in input seconds).
Run it before timings are written (words.txt, beats); if timings exist, shift each t with map_time() below."""
import argparse, json, re, subprocess
from pathlib import Path


def map_time(t, cuts):
    """Input-take seconds -> tightened seconds (a time inside a removed span lands on its start)."""
    shift = 0.0
    for a, b in cuts:
        if t >= b:
            shift += b - a
        elif t > a:
            return round(a - shift, 3)
    return round(t - shift, 3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("face"); ap.add_argument("voice"); ap.add_argument("out")
    ap.add_argument("--keep", type=float, default=0.25)
    ap.add_argument("--min", type=float, default=0.30)
    ap.add_argument("--db", type=float, default=-35)
    a = ap.parse_args()
    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)

    fr = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate",
                         "-of", "csv=p=0", a.face], capture_output=True, text=True).stdout.strip().split("/")
    fps = float(fr[0]) / float(fr[1] if len(fr) > 1 else 1)
    total = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
                                  a.voice], capture_output=True, text=True).stdout)
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", a.voice, "-af", f"silencedetect=noise={a.db}dB:d={a.min}",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    snap = lambda t: round(t * fps) / fps
    cuts = []
    for e, d in re.findall(r"silence_end: ([\d.]+) \| silence_duration: ([\d.]+)", log):
        e, d = float(e), float(d)
        if e > total - 0.05:  # tail silence: the outro holds on it
            continue
        s0, s1 = snap(e - d + a.keep / 2), snap(e - a.keep / 2)
        if s1 - s0 > 0.02:
            cuts.append((s0, s1))

    keep, t0 = [], 0.0
    for s0, s1 in cuts:
        keep.append((t0, s0)); t0 = s1
    keep.append((t0, None))
    vf, af = [], []
    for i, (s0, s1) in enumerate(keep):
        end = f":end={s1:.6f}" if s1 is not None else ""
        vf.append(f"[0:v]trim=start={s0:.6f}{end},setpts=PTS-STARTPTS[v{i}]")
        af.append(f"[1:a]atrim=start={s0:.6f}{end},asetpts=PTS-STARTPTS,afade=t=in:d=0.01,"
                  f"areverse,afade=t=in:d=0.01,areverse[a{i}]")
    n = len(keep)
    fc = ";".join(vf + af) + ";" + "".join(f"[v{i}][a{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=1[v][a]"
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", a.face, "-i", a.voice,
                    "-filter_complex", fc, "-map", "[v]", "-c:v", "libx264", "-crf", "14", "-preset", "medium",
                    "-pix_fmt", "yuv420p", "-an", str(out / "face.mp4"),
                    "-map", "[a]", "-c:a", "pcm_s16le", str(out / "voice.wav")], check=True)
    saved = sum(s1 - s0 for s0, s1 in cuts)
    json.dump({"keep": a.keep, "cuts": cuts, "saved": round(saved, 3)}, open(out / "tighten_map.json", "w"), indent=1)
    print(f"{len(cuts)} pauses trimmed, {saved:.2f} s saved, voice {total:.2f} -> {total - saved:.2f} s")


if __name__ == "__main__":
    assert map_time(5.0, [(1.0, 1.5), (3.0, 3.2)]) == 4.3 and map_time(1.2, [(1.0, 1.5)]) == 1.0
    main()
