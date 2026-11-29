"""Prepare the approved Clipmate social videos for the static landing page.
Usage: python3 tools/prepare-media.py /path/to/originals
Requires ffmpeg/ffprobe. Does not download media or use account credentials.
"""
import concurrent.futures
import hashlib
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1])
ASSETS = ROOT / 'site' / 'assets'
IDS = ['0RPNbnr15i8', '0yJEPrTZgb8', 'Df-Hba3k2ka', 'Df2MKrYjis2',
       'Df_fAQMkTma', 'UXjWpbX6hOA', 'al3oWWE_RlA', 'fwO_6pJ6lkA', 'wss-wTmIhGY']
UNBRANDED = {'Df-Hba3k2ka', 'Df2MKrYjis2'}

def run(args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL)

def prepare(clip_id):
    source = SOURCE / f'{clip_id}.mp4'
    target = ASSETS / f'social-{clip_id}.mp4'
    filters = 'scale=540:960:flags=lanczos,setsar=1'
    if clip_id not in UNBRANDED:
        # Logo and its caption occupy this fixed upper-left region at 540 x 960.
        filters += ',delogo=x=21:y=15:w=117:h=129'
    run(['ffmpeg', '-v', 'error', '-y', '-i', str(source), '-vf', filters,
         '-r', '24', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27',
         '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart',
         '-map_metadata', '-1', str(target)])
    run(['ffmpeg', '-v', 'error', '-y', '-ss', '3', '-i', str(target),
         '-frames:v', '1', '-q:v', '3', str(target.with_suffix('.jpg'))])
    raw = json.loads((SOURCE / f'{clip_id}.info.json').read_text())
    probe = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_format',
                                               '-of', 'json', str(target)]))
    title = raw.get('title', '')
    if title.startswith('Video by '):
        title = {
            'Df-Hba3k2ka': 'Три условия успешного бизнеса',
            'Df2MKrYjis2': 'Почему опоссумам нужны старые деревья',
            'Df_fAQMkTma': 'Зачем чаще спрашивать о планах на детей',
        }[clip_id]
    return {'id': clip_id, 'title': title, 'uploader': raw.get('uploader'),
            'source': raw.get('webpage_url'), 'file': target.name,
            'poster': target.with_suffix('.jpg').name,
            'duration': float(probe['format']['duration']), 'width': 540, 'height': 960,
            'sha256': hashlib.sha256(target.read_bytes()).hexdigest(),
            'watermark': 'none in source' if clip_id in UNBRANDED else 'removed in upper-left region'}

with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    records = list(pool.map(prepare, IDS))
(ASSETS / 'media-manifest.json').write_text(json.dumps(records, ensure_ascii=False, indent=2) + '\n')
print(json.dumps([{'id': r['id'], 'duration': r['duration']} for r in records], ensure_ascii=False))
