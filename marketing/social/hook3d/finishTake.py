"""
Turns the chosen Flow take into V1's opening: covers the phone's notch (it vanishes halfway through the take),
lays the real app screen on the blank glow, and retimes 24 fps to 30. From marketing/social:
  python hook3d/finishTake.py hook3d/flow/from_flow/b1_375fa54e_1080p.mp4
Writes hooks/v01-film/0000.jpg ... and hooks/v01-film/sound.wav (the take's own sound, retimed the same way).
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

OUT = Path("hooks/v01-film")
FPS_IN, FPS_OUT = 24, 30
# Take frames shown one for one at 30 fps (a little faster), except the settled pile, at half speed to read the caption
SLOW_FROM, SLOW_TO = 27, 43
NOTCH_UNTIL = 62
APP_IN = (55, 66)
# Flow's phone is 0.9% taller than ours: only the edge of the screen follows it, the app stays where V1 continues
STRETCH = 1.009
SCREEN_RADIUS = 0.25 / 1.95
SPARK_BGR = np.float32([1.2, 2.6, 3.4])


def read_take(path: str) -> list[np.ndarray]:
    video, frames = cv2.VideoCapture(path), []
    while True:
        ok, frame = video.read()
        if not ok:
            return frames
        frames.append(frame.astype(np.float32))


def rounded(width: int, height: int) -> np.ndarray:
    radius, mask = int(width * SCREEN_RADIUS), np.zeros((height, width), np.float32)
    cv2.rectangle(mask, (radius, 0), (width - radius, height), 1, -1)
    cv2.rectangle(mask, (0, radius), (width, height - radius), 1, -1)
    for x in (radius, width - radius):
        for y in (radius, height - radius):
            cv2.circle(mask, (x, y), radius, 1, -1)
    return mask


def finish(frame: np.ndarray, index: int, corners: list, app: np.ndarray, notch_until: int = NOTCH_UNTIL, app_in: tuple = APP_IN, stretch: float = STRETCH, keep_sparks=1.0) -> np.ndarray:
    height, width = app.shape[:2]
    quad = np.array(corners[min(index, len(corners) - 1)], np.float32)
    flat = np.float32([[0, 0], [width, 0], [width, height], [0, height]])
    to_stage = cv2.getPerspectiveTransform(flat, quad)
    taller = quad.copy()
    taller[2:, 1] = quad[:2, 1][::-1] + (quad[2:, 1] - quad[:2, 1][::-1]) * stretch
    edge_to_stage = cv2.getPerspectiveTransform(flat, taller)
    size = (frame.shape[1], frame.shape[0])
    point = lambda u, v: cv2.perspectiveTransform(np.float32([[[u * width, v * height]]]), to_stage)[0, 0].astype(int)

    if index <= notch_until:
        patch = np.zeros((height, width), np.float32)
        patch[0: int(height * 0.055), int(width * 0.24): int(width * 0.76)] = 1
        soft = cv2.GaussianBlur(cv2.warpPerspective(patch, to_stage, size), (0, 0), 1.2)[..., None]
        x, y = point(0.5, 0.075)
        colour = np.median(frame[max(0, y - 3): y + 4, x - 8: x + 9].reshape(-1, 3), axis=0)
        frame = frame * (1 - soft) + colour * soft

    opacity = float(np.clip((index - app_in[0]) / (app_in[1] - app_in[0]), 0, 1))
    if opacity == 0:
        return frame
    rows = np.linspace(0.08, 0.95, 24)
    glow = np.array([np.percentile(frame[np.clip(point(0.5, v)[1], 0, size[1] - 1), max(0, point(0.12, v)[0]): point(0.88, v)[0]], 60, axis=0) for v in rows])
    ys = [point(0.5, v)[1] for v in rows]
    light = np.stack([np.interp(np.arange(size[1]), ys, glow[:, c]) for c in range(3)], axis=1)[:, None, :]
    mask = cv2.GaussianBlur(cv2.warpPerspective(rounded(width, height), edge_to_stage, size, flags=cv2.INTER_AREA), (0, 0), 1)[..., None]
    screen = cv2.warpPerspective(app, to_stage, size, flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    # Blocks in front of the glow darken it, sparks brighten it: both carry over to the app screen. Flow's grain does not
    ratio = frame / np.maximum(light, 1)
    ratio = np.where(np.abs(ratio - 1) < 0.045, 1, ratio)
    sparks = np.clip((frame - light).min(axis=2, keepdims=True) - 5, 0, None) * SPARK_BGR * keep_sparks
    lit = screen * np.minimum(ratio, 1) + sparks
    return frame * (1 - mask * opacity) + lit * mask * opacity


def main() -> None:
    take_path = sys.argv[1]
    corners = json.loads(Path("hooks/v01-flow/info.json").read_text())["corners"]
    app = cv2.imread("shots/wordlist/type-000.jpg")
    take = [finish(f, i, corners, app) for i, f in enumerate(read_take(take_path))]
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir(parents=True)
    times = [*range(SLOW_FROM), *np.arange(SLOW_FROM, SLOW_TO, 0.5), *range(SLOW_TO, len(take))]
    for n, t in enumerate(times):
        i, part = int(t), t - int(t)
        frame = take[i] if part == 0 else take[i] * (1 - part) + take[min(i + 1, len(take) - 1)] * part
        cv2.imwrite(str(OUT / f"{n:04d}.jpg"), np.clip(frame, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 95])
    parts = [(0, SLOW_FROM, 1.25), (SLOW_FROM, SLOW_TO, 0.625), (SLOW_TO, len(take), 1.25)]
    cuts = ";".join(f"[0:a]atrim={a / FPS_IN}:{b / FPS_IN},asetpts=PTS-STARTPTS,atempo={speed}[p{k}]" for k, (a, b, speed) in enumerate(parts))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", take_path, "-filter_complex", f"{cuts};[p0][p1][p2]concat=n=3:v=0:a=1[a]", "-map", "[a]", "-ar", "48000", str(OUT / "sound.wav")], check=True)
    print(f"{len(times)} frames, {len(times) / FPS_OUT:.2f} s")


if __name__ == "__main__":
    main()
