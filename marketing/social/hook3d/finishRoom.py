"""
Turns the Flow take into V8's opening: lays the real app on the phone once the room is back in it, and leaves out
the still parts. The phone needed no repair in this take. From marketing/social:
  python hook3d/finishRoom.py hook3d/flow/from_flow/v8_296cd120_1080p.mp4 [<test folder> <take frame,...>]
Writes hooks/v08-film/0000.jpg ... and sound.wav. Needs hooks/v08-flow (--flow render). Frame numbers are the take's.
"""
import json
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

from finishTake import finish, read_take

OUT = Path("hooks/v08-film")
FPS_IN, FPS_OUT = 24, 30
# Take frames shown one for one (from, to, step); the finished room stands long, so there every second frame. Ends as the camera rests on the phone
KEEP = [(2, 70, 1), (70, 90, 2), (90, 127, 1)]
APP_IN = (100, 107)


def main() -> None:
    take_path = sys.argv[1]
    test_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    corners = json.loads(Path("hooks/v08-flow/info.json").read_text())["corners"]
    app = cv2.imread("shots/room/room-0.jpg")
    take = read_take(take_path)
    order = [n for part in KEEP for n in range(*part)]
    out_dir = test_dir or OUT
    shutil.rmtree(out_dir, ignore_errors=True)
    out_dir.mkdir(parents=True)

    def save(at: int) -> None:
        n = order[at]
        # The glow is even, so nothing in front of it has to carry over but the shrinking room, gone before the app is in
        frame = finish(take[n], n, corners, app, notch_until=-1, app_in=APP_IN, stretch=1.0, keep_sparks=0.0)
        name = f"t{n:04d}.jpg" if test_dir else f"{at:04d}.jpg"
        cv2.imwrite(str(out_dir / name), np.clip(frame, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 95])

    wanted = [i for i, n in enumerate(order) if len(sys.argv) < 4 or str(n) in sys.argv[3].split(",")]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(save, wanted))
    cuts = ";".join(f"[0:a]atrim={a / FPS_IN}:{b / FPS_IN},asetpts=PTS-STARTPTS,atempo={step * FPS_OUT / FPS_IN}[p{k}]" for k, (a, b, step) in enumerate(KEEP))
    joined = "".join(f"[p{k}]" for k in range(len(KEEP)))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", take_path, "-filter_complex", f"{cuts};{joined}concat=n={len(KEEP)}:v=0:a=1[a]", "-map", "[a]", "-ar", "48000", str(out_dir / "sound.wav")], check=True)
    print(f"{len(order)} frames, {len(order) / FPS_OUT:.2f} s")


if __name__ == "__main__":
    main()
