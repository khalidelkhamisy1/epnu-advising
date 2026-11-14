"""Order any number of attached clips, whatever their names.
python3 order_clips.py <files...>  -> prints JSON list [{path, order_key, dur, w, h, fps, rotation, hdr}]
Order: number in the filename (part1, 2.mov, clip_03) → else recording time (creation_time) → else name."""
import json, os, re, subprocess, sys


def probe(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-show_entries',
                        'format=duration:format_tags=creation_time:stream=codec_type,width,height,r_frame_rate,color_transfer:stream_side_data=rotation',
                        '-of', 'json', p], capture_output=True, text=True)
    j = json.loads(r.stdout or '{}')
    v = next((s for s in j.get('streams', []) if s.get('codec_type') == 'video'), {})
    rot = 0
    for sd in v.get('side_data_list', []) or []:
        rot = int(sd.get('rotation', 0) or 0)
    num, den = (v.get('r_frame_rate', '30/1').split('/') + ['1'])[:2]
    w, h = v.get('width', 0), v.get('height', 0)
    if abs(rot) == 90:
        w, h = h, w
    return {'dur': float(j.get('format', {}).get('duration', 0)), 'w': w, 'h': h, 'fps': round(float(num) / float(den or 1), 3),
            'rotation': rot, 'hdr': v.get('color_transfer') in ('arib-std-b67', 'smpte2084'),
            'created': j.get('format', {}).get('tags', {}).get('creation_time', '')}


files = [f for f in sys.argv[1:] if os.path.isfile(f)]
info = []
for f in files:
    m = re.findall(r'\d+', os.path.splitext(os.path.basename(f))[0])
    d = probe(f)
    d.update(path=os.path.abspath(f), num=int(m[-1]) if m else None)
    info.append(d)
has_num = all(d['num'] is not None for d in info) and len({d['num'] for d in info}) == len(info)
info.sort(key=lambda d: (d['num'],) if has_num else (d['created'] or '9999', os.path.basename(d['path'])))
for i, d in enumerate(info):
    d['order'] = i + 1
    d['order_by'] = 'filename number' if has_num else ('recording time' if d['created'] else 'name')
print(json.dumps(info, ensure_ascii=False, indent=1))
