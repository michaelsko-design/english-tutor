"""
Turns the Flow take into V2's opening: lays the "5" on the timer's face, following it frame by frame, keeps the button on
top steel (Flow turned it orange halfway), and lays the real app on the phone. From marketing/social:
  python hook3d/finishTimer.py hook3d/flow/from_flow/v02_5e6c2e52_1080p.mp4 [<test folder> <take frame,...>]
Writes hooks/v02-film/0000.jpg ... and sound.wav. Needs hooks/v02-flow (--flow render). Frame numbers are the take's.
"""
import json
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

from finishTake import read_take, rounded

OUT = Path("hooks/v02-film")
FPS_IN, FPS_OUT = 24, 30
# The first frames and the wait before the screen wakes (all is still there) are left out; one take frame is one of ours
KEEP = [(5, 59), (67, 108)]
FACE_FROM, FACE_SEEN, MODEL_FROM = 24, 29, 60
# The face is cut off by the picture's edge in the first frames: its place read by eye (centre x, centre y)
ENTERS = {24: (1152, 1048), 25: (1100, 1047), 26: (1047, 1046), 27: (992, 1045), 28: (925, 1042)}
ENTER_SIZE = 233
# The timer's lean, from where its button stands above the face (take frame, degrees; clockwise is positive)
LEAN = ((24, 29, 32, 33, 35, 37, 39, 41, 42, 43, 44, 45), (-14, -14, -14, -9, -4, 2.5, 3.3, 4.4, 4.8, 2, 0.5, 0))
# How far the timer smears in one frame, as a part of its movement between frames
SMEAR = 0.5
ORANGE_BUTTON_FROM = 50
APP_IN = (70, 78)


def ellipse_of_face(frame: np.ndarray) -> tuple:
    """Centre and size of the cream disc with the orange ring around it"""
    hue, saturation, value = cv2.split(cv2.cvtColor(np.uint8(frame), cv2.COLOR_BGR2HSV))
    orange = np.uint8((hue > 4) & (hue < 17) & (saturation > 170) & (value > 140))
    cream = np.uint8((hue > 8) & (hue < 32) & (saturation > 8) & (saturation < 75) & (value > 205))
    cream[:, :600] = 0
    count, labels, stats, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(cream, cv2.MORPH_OPEN, np.ones((5, 5))))
    kernel = np.ones((25, 25))
    ringed = lambda i: orange[(cv2.dilate(np.uint8(labels == i), kernel) - np.uint8(labels == i)) > 0].mean()
    disc = max((i for i in range(1, count) if stats[i][4] > 4000), key=ringed)
    outline = max(cv2.findContours(np.uint8(labels == disc), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)
    (x, y), (w, h), _ = cv2.fitEllipse(cv2.convexHull(outline))
    return x, y, w, h


def face_places(take: list, quads: np.ndarray) -> dict:
    places = {n: (*centre, ENTER_SIZE, ENTER_SIZE) for n, centre in ENTERS.items()}
    places |= {n: ellipse_of_face(take[n]) for n in range(FACE_SEEN, MODEL_FROM)}
    # Later the timer stands still and the camera is ours: its place comes from our scene, which also knows it past the edge
    middle = lambda n: np.array([*quads[n].mean(0), np.linalg.norm(quads[n][1] - quads[n][0]), np.linalg.norm(quads[n][3] - quads[n][0])])
    joint = np.array(places[MODEL_FROM - 1]) - middle(MODEL_FROM - 1)
    print("Flow against our timer at rest, px:", joint.round(1))
    return places | {n: tuple(middle(n) + joint * middle(n)[2] / middle(MODEL_FROM)[2]) for n in range(MODEL_FROM, len(take))}


def with_face(frame: np.ndarray, label: np.ndarray, place: tuple, lean: float, move: np.ndarray) -> np.ndarray:
    x, y, w, h = place
    if x - w / 2 > frame.shape[1] or y - h / 2 > frame.shape[0]:
        return frame
    side = label.shape[0]
    # Only the piece of the picture around the face
    reach = max(w, h) / 2 + np.linalg.norm(move) + 8
    left, top = max(int(x - reach), 0), max(int(y - reach), 0)
    piece = (slice(top, min(int(y + reach), frame.shape[0])), slice(left, min(int(x + reach), frame.shape[1])))
    whole, frame, x, y = frame.copy(), frame[piece], x - left, y - top
    size = (frame.shape[1], frame.shape[0])
    turn = np.radians(lean)
    turned = np.array([[np.cos(turn), -np.sin(turn)], [np.sin(turn), np.cos(turn)]])
    # The print is drawn a little inside the disc
    scale = np.diag([w / side, h / side]) @ turned
    matrix = np.hstack([scale, (np.array([x, y]) - scale @ [side / 2, side / 2])[:, None]])
    premultiplied = np.float32(label[..., :3]) * (np.float32(label[..., 3:]) / 255)
    layer = np.dstack([premultiplied, np.float32(label[..., 3]) / 255])
    steps = max(1, int(np.linalg.norm(move) * SMEAR))
    laid = np.zeros((*frame.shape[:2], 4), np.float32)
    for k in range(steps):
        shifted = matrix.copy()
        shifted[:, 2] += move * SMEAR * ((k + 0.5) / steps - 0.5)
        laid += cv2.warpAffine(layer, shifted, size, flags=cv2.INTER_AREA) / steps
    laid = cv2.GaussianBlur(laid, (0, 0), 0.9)
    # The light on the disc stays on the print
    shade = np.clip(cv2.GaussianBlur(frame, (0, 0), 3) / np.float32([208, 234, 246]), 0.6, 1.05)
    whole[piece] = frame * (1 - laid[..., 3:] * 0.96) + laid[..., :3] * 0.96 * shade
    return whole


def with_steel_button(frame: np.ndarray, place: tuple) -> np.ndarray:
    x, y, w, h = place
    radius = h / 2
    top, bottom, left, right = (int(v) for v in (y - 1.8 * radius, y - 1.3 * radius, x - 0.5 * radius, x + 0.5 * radius))
    top, left, right = max(top, 0), max(left, 0), min(right, frame.shape[1])
    if left >= right or top >= bottom or top >= frame.shape[0]:
        return frame
    part = frame[top:bottom, left:right]
    hue, saturation, _ = cv2.split(cv2.cvtColor(np.uint8(part), cv2.COLOR_BGR2HSV))
    is_orange = np.float32((hue > 3) & (hue < 18) & (saturation > 110))
    mask = cv2.GaussianBlur(cv2.dilate(cv2.morphologyEx(is_orange, cv2.MORPH_OPEN, np.ones((5, 5))), np.ones((5, 5))), (0, 0), 1.3)[..., None]
    light = part.max(axis=2, keepdims=True)
    grey = np.clip((light - 130) * 1.15 + 45, 50, 225) * np.float32([1.0, 0.98, 0.95])
    result = frame.copy()
    result[top:bottom, left:right] = part * (1 - mask) + grey * mask
    return result


def with_app(frame: np.ndarray, n: int, corners: list, app: np.ndarray) -> np.ndarray:
    wake = float(np.clip((n - APP_IN[0]) / (APP_IN[1] - APP_IN[0]), 0, 1))
    if wake == 0:
        return frame
    height, width = app.shape[:2]
    to_stage = cv2.getPerspectiveTransform(np.float32([[0, 0], [width, 0], [width, height], [0, height]]), np.float32(corners[n]))
    size = (frame.shape[1], frame.shape[0])
    mask = cv2.GaussianBlur(cv2.warpPerspective(rounded(width, height), to_stage, size, flags=cv2.INTER_AREA), (0, 0), 1)[..., None]
    screen = cv2.warpPerspective(app, to_stage, size, flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    return frame * (1 - mask) + screen * wake * mask


def main() -> None:
    take_path = sys.argv[1]
    test_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    info = json.loads(Path("hooks/v02-flow/info.json").read_text())
    app = cv2.imread("shots/mission-explorer/home.jpg")
    label = cv2.imread("hooks/v02-labels/label-0.png", cv2.IMREAD_UNCHANGED)
    take = read_take(take_path)
    places = face_places(take, np.float32(info["quads"])[:, 0])
    order = [n for a, b in KEEP for n in range(a, b)]
    out_dir = test_dir or OUT
    shutil.rmtree(out_dir, ignore_errors=True)
    out_dir.mkdir(parents=True)

    def save(at: int) -> None:
        n = order[at]
        frame = take[n]
        if n >= ORANGE_BUTTON_FROM:
            frame = with_steel_button(frame, places[n])
        if n >= FACE_FROM:
            before, after = places.get(n - 1, places[n]), places.get(n + 1, places[n])
            frame = with_face(frame, label, places[n], float(np.interp(n, *LEAN)), (np.array(after[:2]) - before[:2]) / 2)
        frame = with_app(frame, n, info["corners"], app)
        name = f"t{n:04d}.jpg" if test_dir else f"{at:04d}.jpg"
        cv2.imwrite(str(out_dir / name), np.clip(frame, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 95])

    wanted = [i for i, n in enumerate(order) if len(sys.argv) < 4 or str(n) in sys.argv[3].split(",")]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(save, wanted))
    speed = FPS_OUT / FPS_IN
    cuts = ";".join(f"[0:a]atrim={a / FPS_IN}:{b / FPS_IN},asetpts=PTS-STARTPTS,atempo={speed}[p{k}]" for k, (a, b) in enumerate(KEEP))
    joined = "".join(f"[p{k}]" for k in range(len(KEEP)))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", take_path, "-filter_complex", f"{cuts};{joined}concat=n={len(KEEP)}:v=0:a=1[a]", "-map", "[a]", "-ar", "48000", str(out_dir / "sound.wav")], check=True)
    print(f"{len(order)} frames, {len(order) / FPS_OUT:.2f} s")


if __name__ == "__main__":
    main()
