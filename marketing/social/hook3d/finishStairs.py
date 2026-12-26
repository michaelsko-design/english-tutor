"""
Turns the Flow take into V4's opening: writes the grades on the three books (they follow the books, go behind the bag and
the yellow steps, and take the books' shadows) and lays the real app on the phone. From marketing/social:
  python hook3d/finishStairs.py hook3d/flow/from_flow/v4_take2_74d8d12f_1080p.mp4 [<test folder> <take frame,...>]
Writes hooks/v04-film/0000.jpg ... and sound.wav. Needs hooks/v04-flow (--flow render) and hooks/v04 (its label-*.png).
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

OUT = Path("hooks/v04-film")
FPS_IN, FPS_OUT = 24, 30
# One take frame is one of ours: Flow saw the shot a fifth slower
KEEP = (1, 141)
# Flow lets the bag reach the top of the red book by itself once, which spoils the story: from STUCK the film goes to GO_ON,
# where the bag stands in the same place. Around the join it runs at half speed: the bag is stuck in front of the wall
STUCK, GO_ON, HALF_SPEED, BLEND = 44, 73, 3, 3
# Flow's camera follows ours until here, then starts its move to the phone later
SAME_UNTIL = 92
LIT_FROM, APP_IN, SETTLE = 110, (106, 112), (130, 139)
REFERENCE = 48
# Where each grade stands on Flow's books in the reference frame (px, clockwise from the top left), and its colour:
# grade 5 is written in ink on the page edges, which Flow turned to the front
PLACES = {
    0: ([(262, 1660), (686, 1698), (684, 1752), (262, 1712)], (92, 52, 24)),
    1: ([(285, 1524), (700, 1555), (698, 1623), (285, 1591)], (226, 246, 255)),
    2: ([(410, 1184), (788, 1201), (786, 1423), (410, 1405)], (226, 246, 255)),
}


def book_masks(frame: np.ndarray) -> list:
    """Where each book's own colour is seen: not under the bag, the yellow steps or anything else before it"""
    hue, saturation, value = cv2.split(cv2.cvtColor(np.uint8(np.clip(frame, 0, 255)), cv2.COLOR_BGR2HSV))
    pages = (saturation < 105) & (hue < 40) & (value > 60)
    green = (hue > 29) & (hue < 60) & (saturation > 60)
    red = ((hue < 9) | (hue > 170)) & (saturation > 110)
    close = lambda mask: cv2.morphologyEx(np.uint8(mask), cv2.MORPH_CLOSE, np.ones((7, 7)))
    return [cv2.GaussianBlur(np.float32(close(mask)), (0, 0), 0.9) for mask in (pages, green, red)]


def with_grades(frame: np.ndarray, places: list, labels: list) -> np.ndarray:
    size = (frame.shape[1], frame.shape[0])
    masks = book_masks(frame)
    for label, place, colour, mask in zip(labels, places, (PLACES[i][1] for i in range(3)), masks):
        if place is None:
            continue
        height, width = label.shape
        matrix = cv2.getPerspectiveTransform(np.float32([[0, 0], [width, 0], [width, height], [0, height]]), np.float32(place))
        alpha = cv2.GaussianBlur(cv2.warpPerspective(label, matrix, size, flags=cv2.INTER_AREA), (0, 0), 0.8) * mask * 0.94
        if alpha.max() < 0.02:
            continue
        # The light on the book, without its weave, stays on the letters
        light = cv2.GaussianBlur(frame.max(axis=2), (0, 0), 5)
        inside = cv2.warpPerspective(np.full((height, width), 255, np.uint8), matrix, size) > 0
        bright = np.percentile(light[inside], 60)
        shade = np.clip(light / bright, 0.42, 1.04)[..., None]
        frame = frame * (1 - alpha[..., None]) + np.float32(colour) * shade * alpha[..., None]
    return frame


def follow(take: list, start: int, end: int, place: np.ndarray) -> dict:
    """A place on a book from frame `start` on, by the weave, bands and edges around it: there the camera is Flow's own"""
    grey = [cv2.cvtColor(np.uint8(take[n]), cv2.COLOR_BGR2GRAY) for n in range(start, end + 1)]
    places, place = {start: place}, np.float32(place)
    for k in range(end - start):
        around = np.zeros_like(grey[k])
        middle = place.mean(0)
        cv2.fillConvexPoly(around, np.int32(middle + (place - middle) * [1.75, 1.5]), 255)
        points = cv2.goodFeaturesToTrack(grey[k], 300, 0.004, 6, mask=around)
        if points is None or len(points) < 12:
            break
        moved, found, _ = cv2.calcOpticalFlowPyrLK(grey[k], grey[k + 1], points, None, winSize=(31, 31), maxLevel=4)
        found = found[:, 0] == 1
        if found.sum() < 6:
            break
        move, _ = cv2.estimateAffinePartial2D(points[found], moved[found], ransacReprojThreshold=1.5)
        if move is None:
            break
        place = np.float32(cv2.transform(place[None], move)[0])
        places[start + k + 1] = place
    return places


def camera_step(before: np.ndarray, after: np.ndarray) -> np.ndarray:
    """How the camera moved between two frames, from everything that stands still (2x3)"""
    old, new = (cv2.cvtColor(np.uint8(f), cv2.COLOR_BGR2GRAY) for f in (before, after))
    points = cv2.goodFeaturesToTrack(old, 800, 0.004, 9)
    moved, found, _ = cv2.calcOpticalFlowPyrLK(old, new, points, None, winSize=(41, 41), maxLevel=5)
    found = found[:, 0] == 1
    move, _ = cv2.estimateAffinePartial2D(points[found], moved[found], ransacReprojThreshold=1.5)
    return move


def lit_screen(frame: np.ndarray, n: int) -> np.ndarray:
    """The box around the phone's lit screen: left, top, right, bottom"""
    _, saturation, value = cv2.split(cv2.cvtColor(np.uint8(frame), cv2.COLOR_BGR2HSV))
    lit = cv2.morphologyEx(np.uint8((saturation < 45) & (value > (115 if n < 115 else 200))), cv2.MORPH_OPEN, np.ones((9, 9)))
    _, labels, stats, _ = cv2.connectedComponentsWithStats(lit)
    x, y, w, h, _ = stats[labels[900, 540]]
    return np.float32([x, y, x + w, y + h])


def main() -> None:
    take_path = sys.argv[1]
    test_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    info = json.loads(Path("hooks/v04-flow/info.json").read_text())
    corners, quads = np.float32(info["corners"]), np.float32(info["quads"])
    app = cv2.imread("shots/placement/test-intro.jpg")
    labels = [np.float32(cv2.imread(f"hooks/v04/label-{i}.png", cv2.IMREAD_UNCHANGED)[..., 3]) / 255 for i in range(3)]
    take = read_take(take_path)
    last = len(take) - 1

    # Which of our frames has the camera where Flow's frame n has it, found by the size of the phone's screen
    boxes = {n: lit_screen(take[n], n) for n in range(LIT_FROM, last + 1)}
    widths = np.linalg.norm(corners[:, 1] - corners[:, 0], axis=1)
    grows = slice(SAME_UNTIL, int(np.argmax(widths > widths[-1] - 0.5)) + 1)
    lit = {n: float(np.interp(box[2] - box[0], widths[grows], np.arange(grows.start, grows.stop))) for n, box in boxes.items()}
    print("camera:", {n: round(lit[n], 1) for n in list(lit)[:26:3]})
    ours = lambda n: float(np.interp(n, [0, SAME_UNTIL, *lit], [0, SAME_UNTIL, *lit.values()]))
    at = lambda path, t: path[int(t)] * (1 - t % 1) + path[min(int(t) + 1, len(path) - 1)] * (t % 1)

    square = np.float32([[0, 0], [1, 0], [1, 1], [0, 1]])
    warp = lambda points, a, b: cv2.perspectiveTransform(np.float32(points)[None], cv2.getPerspectiveTransform(np.float32(a), np.float32(b)))[0]
    spots = [warp(PLACES[i][0], quads[REFERENCE][i], square) for i in range(3)]

    place_at = lambda book, n: warp(spots[book], square, quads[n][book])
    tracked = [follow(take, SAME_UNTIL, KEEP[1] - 1, place_at(book, SAME_UNTIL)) for book in range(3)]

    def screen_at(n: int) -> np.ndarray:
        model = at(corners, ours(n))
        if n not in boxes:
            return model
        # Our screen's slight slant, in the box measured on the take; at the end exactly where the video goes on
        low, high = model.min(0), model.max(0)
        seen = (model - low) / (high - low) * (boxes[n][2:] - boxes[n][:2]) + boxes[n][:2]
        settled = float(np.clip((n - SETTLE[0]) / (SETTLE[1] - SETTLE[0]), 0, 1))
        return seen * (1 - settled) + corners[-1] * settled

    def with_app(frame: np.ndarray, n: int) -> np.ndarray:
        wake = float(np.clip((n - APP_IN[0]) / (APP_IN[1] - APP_IN[0]), 0, 1))
        if wake == 0:
            return frame
        height, width = app.shape[:2]
        matrix = cv2.getPerspectiveTransform(np.float32([[0, 0], [width, 0], [width, height], [0, height]]), np.float32(screen_at(n)))
        size = (frame.shape[1], frame.shape[0])
        # A little larger than the glow, so none of it is left around the app
        mask = cv2.warpPerspective(rounded(width, height), matrix, size, flags=cv2.INTER_AREA)
        reach = int(np.linalg.norm(screen_at(n)[1] - screen_at(n)[0]) * 0.012) * 2 + 1
        mask = cv2.GaussianBlur(cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (reach, reach))), (0, 0), 1)[..., None]
        screen = cv2.warpPerspective(app, matrix, size, flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        return frame * (1 - mask) + screen * wake * mask

    order = [n for n in range(*KEEP) if not STUCK < n < GO_ON]
    before = [*range(KEEP[0], STUCK - HALF_SPEED), *np.arange(STUCK - HALF_SPEED, STUCK + 0.1, 0.5)]
    join = [(STUCK, GO_ON, (k + 1) / (BLEND + 1)) for k in range(BLEND)]
    after = [*np.arange(GO_ON, GO_ON + HALF_SPEED, 0.5), *range(GO_ON + HALF_SPEED, KEEP[1])]
    whole = lambda t: (int(t), min(int(t) + 1, KEEP[1] - 1), t % 1)
    shown = [*map(whole, before), *join, *map(whole, after)]
    out_dir = test_dir or OUT
    shutil.rmtree(out_dir, ignore_errors=True)
    out_dir.mkdir(parents=True)

    finished = {}
    step = camera_step(take[STUCK], take[GO_ON])
    still = np.float64([[1, 0, 0], [0, 1, 0]])

    def finish(n: int) -> None:
        places = [place_at(book, n) if n <= SAME_UNTIL else tracked[book].get(n) for book in range(3)]
        frame = with_app(with_grades(take[n], places, labels), n)
        if n <= STUCK:
            # The camera's drift over the part left out is spread over the part before it, so the two sides meet
            part = (n - KEEP[0]) / (STUCK - KEEP[0])
            frame = cv2.warpAffine(frame, still * (1 - part) + step * part, (frame.shape[1], frame.shape[0]), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        finished[n] = np.clip(frame, 0, 255).astype(np.uint8)

    def save(name: str, frame: np.ndarray) -> None:
        cv2.imwrite(str(out_dir / name), frame, [cv2.IMWRITE_JPEG_QUALITY, 95])

    wanted = [n for n in order if len(sys.argv) < 4 or str(n) in sys.argv[3].split(",")]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(finish, wanted))
        if test_dir:
            list(pool.map(lambda n: save(f"t{n:04d}.jpg", finished[n]), wanted))
            return
        mixed = lambda a, b, part: finished[a] if part == 0 else cv2.addWeighted(finished[a], 1 - part, finished[b], part, 0)
        list(pool.map(lambda i: save(f"{i:04d}.jpg", mixed(*shown[i])), range(len(shown))))
    parts = [(KEEP[0], STUCK, len(before) + BLEND / 2), (GO_ON, KEEP[1], len(after) + BLEND / 2)]
    cuts = ";".join(f"[0:a]atrim={a / FPS_IN}:{b / FPS_IN},asetpts=PTS-STARTPTS,atempo={(b - a) / FPS_IN / (count / FPS_OUT)}[p{k}]" for k, (a, b, count) in enumerate(parts))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", take_path, "-filter_complex", f"{cuts};[p0][p1]concat=n=2:v=0:a=1[a]", "-map", "[a]", "-ar", "48000", str(out_dir / "sound.wav")], check=True)
    print(f"{len(shown)} frames, {len(shown) / FPS_OUT:.2f} s; steps slide in at {(len(before) + BLEND + 2 * HALF_SPEED) / FPS_OUT:.2f} s")


if __name__ == "__main__":
    main()
