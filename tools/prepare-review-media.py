"""Prepare the three unbranded Clipmate clips selected for review r4.
Usage: python3 tools/prepare-review-media.py /path/to/downloaded-originals
Requires ffmpeg. Does not download media or use account credentials.
"""
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1])
ASSETS = ROOT / "site" / "assets"
for clip_id in ["-mJs2hm_VAQ", "IGhwFhr0gs4", "dNepayD-QG4"]:
    target = ASSETS / f"example-{clip_id}.mp4"
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-i", str(SOURCE / f"{clip_id}.mp4"),
        "-vf", "scale=540:960:flags=lanczos,setsar=1", "-r", "24",
        "-c:v", "libx264", "-crf", "25", "-preset", "veryfast", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", "-map_metadata", "-1",
        str(target),
    ], check=True)
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-ss", "3", "-i", str(target),
        "-frames:v", "1", str(target.with_suffix(".jpg")),
    ], check=True)
