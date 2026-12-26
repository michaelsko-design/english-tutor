"""
Turns the Flow take into V5's opening. The take is beautiful but has two mistakes, repaired here: a sixth check mark
on a wrong day (painted over with the empty paper from before it came), and the ring drops off the calendar instead of
turning green (the fall is left out; the take's own ring is cut out and flipped here). Then the days, "מבחן" and the app
are laid on. From marketing/social:
  python hook3d/finishExam.py hook3d/flow/from_flow/v5_e406e577_1080p.mp4 [<test folder> <film frame,...>]
Writes hooks/v05-film/0000.jpg ... and sound.wav. Needs hooks/v05-flow (--flow render).
Everything on the calendar is placed in the take's frame REF, where the calendar is empty of the ring.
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

OUT = Path("hooks/v05-film")
FPS_IN, FPS_OUT = 24, 30
REF, STILL, EMPTY = 102, 72, 13
# Film: take frames 0-74, the flip and a rest (made here, over STILL's calendar), take frames 102-137
UNTIL, FLIP_FRAMES, REST_FRAMES, LAST = 74, 13, 8, 137
CALENDAR_GONE = 128
ZOOM_AT = (545, 2063)
RING_WIDER, RING_FROM = 1.2, 8
EXTRA_TICK_FROM, EXTRA_SHADOW_UNTIL = 30, 42
WAKE_FRAMES = 5
SHADOW_SHIFT, SHADOW_DEPTH = (40, 44), 0.36
APP_IN = (103, 109)
SIZE = (1080, 1920)


def zoom(scale: float) -> np.ndarray:
    return np.array([[scale, 0, ZOOM_AT[0] * (1 - scale)], [0, scale, ZOOM_AT[1] * (1 - scale)], [0, 0, 1]])


def moves_from_ref(take: list) -> dict:
    """The calendar's movement: affine from REF to every frame before the camera has left it."""
    sift, grey = cv2.SIFT_create(5000), {}
    def features(n: int, bottom: int):
        mask = np.zeros(SIZE[::-1], np.uint8)
        mask[:max(bottom, 60)] = 255
        return sift.detectAndCompute(cv2.cvtColor(take[n].astype(np.uint8), cv2.COLOR_BGR2GRAY), mask)
    def between(a, b) -> np.ndarray:
        pairs = cv2.BFMatcher().knnMatch(a[1], b[1], k=2)
        good = [p for p, q in pairs if p.distance < 0.8 * q.distance]
        move, inliers = cv2.estimateAffinePartial2D(np.float32([a[0][p.queryIdx].pt for p in good]), np.float32([b[0][p.trainIdx].pt for p in good]), ransacReprojThreshold=3)
        assert move is not None and inliers.sum() >= 8, "lost the calendar"
        return np.vstack([move, [0, 0, 1]])
    ref = features(REF, 1270)
    moves = {n: between(ref, features(n, 1270)) for n in range(0, UNTIL + 1, 6)}
    moves[UNTIL] = between(ref, features(UNTIL, 1270))
    known = sorted(moves)
    for n in range(UNTIL + 1):
        moves[n] = np.array([[np.interp(n, known, [moves[k][r, c] for k in known]) for c in range(3)] for r in range(3)])
    # The push blurs the calendar: there the whole picture is matched, one zoom around ZOOM_AT, frame after frame
    moves[REF], scales = np.eye(3), {REF: 1.0}
    small = lambda n: cv2.GaussianBlur(cv2.resize(cv2.cvtColor(take[n].astype(np.uint8), cv2.COLOR_BGR2GRAY), None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA), (0, 0), 1.5).astype(np.float32)
    # Down to the calendar's lower edge; the desk and the phone are nearer to the camera and move differently
    ref_small, quarter = small(REF), np.diag([0.25, 0.25, 1])
    ref_mask = np.zeros_like(ref_small)
    ref_mask[60: 317] = 1
    for n in range(REF + 1, CALENDAR_GONE):
        now, guess = small(n), scales[n - 1] * scales[n - 1] / scales.get(n - 2, 1.0)
        def miss(scale: float) -> float:
            move = (quarter @ zoom(scale) @ np.linalg.inv(quarter))[:2].astype(np.float32)
            size = now.shape[::-1]
            seen = cv2.warpAffine(ref_mask, move, size) > 0.99
            a, b = cv2.warpAffine(ref_small, move, size)[seen], now[seen]
            return 1 - np.corrcoef(a, b)[0, 1]
        tries = np.linspace(guess * 0.95, guess * 1.08, 53)
        best = tries[np.argmin([miss(v) for v in tries])]
        tries = np.linspace(best * 0.997, best * 1.003, 13)
        scales[n] = float(tries[np.argmin([miss(v) for v in tries])])
        moves[n] = zoom(scales[n])
    print("zoom", {n: round(v, 3) for n, v in scales.items()})
    return moves


def warp(image: np.ndarray, move: np.ndarray) -> np.ndarray:
    return cv2.warpAffine(image, move[:2].astype(np.float32), SIZE, flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def warp_blurred(image: np.ndarray, moves: list) -> np.ndarray:
    return np.mean([cv2.warpAffine(image, m[:2].astype(np.float32), SIZE, flags=cv2.INTER_AREA) for m in moves], axis=0)


def is_magnet(frame: np.ndarray) -> np.ndarray:
    """How much of each pixel is check mark or ring and not paper."""
    colours = frame.max(axis=2) - frame.min(axis=2)
    return cv2.GaussianBlur(np.clip((colours / np.maximum(frame.max(axis=2), 1) - 0.4) / 0.2, 0, 1), (0, 0), 0.8)[..., None]


def box_mask(points, soft: float) -> np.ndarray:
    mask = np.zeros(SIZE[::-1], np.float32)
    cv2.fillPoly(mask, [np.int32(points)], 1)
    return cv2.GaussianBlur(mask, (0, 0), soft)[..., None]


class Calendar:
    def __init__(self, take: list, quads: np.ndarray, label: np.ndarray):
        self.take, self.moves = take, moves_from_ref(take)
        grid = cv2.perspectiveTransform(np.float32([quads[STILL]]), np.linalg.inv(self.moves[STILL]))[0]
        self.to_ref = cv2.getPerspectiveTransform(np.float32([[0, 0], [7, 0], [7, 5], [0, 5]]), np.float32(grid))
        flat = np.float32([[0, 0], [label.shape[1], 0], [label.shape[1], label.shape[0]], [0, label.shape[0]]])
        self.print = cv2.warpPerspective(label, cv2.getPerspectiveTransform(flat, np.float32(grid)), SIZE, flags=cv2.INTER_AREA)
        back = lambda n: warp(take[n], np.linalg.inv(self.moves[n]))
        self.empty = back(EMPTY)
        self.tick_box = box_mask(self.cells([(1.98, 1.2), (3.45, 1.2), (3.45, 3.3), (2.06, 3.3), (2.06, 3.0), (1.98, 2.9)]), 1.5)
        self.shadow_box = box_mask(self.cells([(1.98, 1.2), (4.7, 1.2), (4.7, 3.9), (2.7, 3.9), (2.1, 3.2), (1.98, 2.9)]), 1.5)
        self.plate = take[REF] * (1 - self.tick_box) + self.empty * self.tick_box
        self.cut_ring(back(STILL))

    def cells(self, points) -> np.ndarray:
        return cv2.perspectiveTransform(np.float32([points]), self.to_ref)[0]

    def cut_ring(self, still: np.ndarray) -> None:
        blue, green, red = cv2.split(still)
        mask = np.uint8(red - np.maximum(blue, green) > 55)
        near = np.uint8(box_mask(self.cells([(1.6, 3.7), (3.4, 3.7), (3.4, 5.5), (1.6, 5.5)]), 1)[..., 0] > 0.5)
        mask = cv2.morphologyEx(mask & near, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        outline = max(cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)
        (self.x, self.y), (width, height), _ = cv2.minAreaRect(outline)
        x, y, width, height = cv2.boundingRect(outline)
        self.x, self.y, self.ring_size = x + width / 2, y + height / 2, (width, height)
        filled = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)).astype(np.float32)
        self.ring_mask = cv2.GaussianBlur(cv2.erode(filled, np.ones((3, 3))), (0, 0), 0.8)
        # The ring's colour runs on past its edge, so a soft edge doesn't bring the paper along
        spread, weight = cv2.GaussianBlur(still * filled[..., None], (0, 0), 3), cv2.GaussianBlur(filled, (0, 0), 3)[..., None]
        self.ring = np.where(filled[..., None] > 0, still, spread / np.maximum(weight, 1e-3))
        # The other side: the check marks' green, with the ring's own light and shine
        light, shine = self.ring[..., 2:3], np.minimum(self.ring[..., 0:1], self.ring[..., 1:2])
        self.green_ring = np.clip(light * np.float32([0.20, 0.70, 0.13]) + shine * np.float32([0.8, 0.45, 0.8]), 0, 255)

    def ring_layer(self, turn: float = 0.0, lift: float = 0.0) -> tuple:
        """The ring as it lies in REF, wider than the take's so the word fits; `turn` in half turns, `lift` 0-1."""
        across = max(abs(np.cos(np.pi * turn)), 0.09)
        grow = 1 + 0.12 * lift
        move = np.float32([[RING_WIDER * across * grow, 0, 0], [0, grow, 0]])
        move[:, 2] = np.float32([self.x, self.y - 10 * lift]) - move[:, :2] @ np.float32([self.x, self.y])
        place = lambda image: cv2.warpAffine(image, move, SIZE, flags=cv2.INTER_AREA)
        mask = place(self.ring_mask)
        colour = place(self.green_ring if turn > 0.5 else self.ring) * (1 - 0.45 * np.sin(np.pi * turn))
        shadow = np.zeros_like(mask)
        for part in np.linspace(0.8 * lift, 1 + 1.2 * lift, 14):
            shift = np.float32([[1, 0, SHADOW_SHIFT[0] * part], [0, 1, SHADOW_SHIFT[1] * part]])
            shadow = np.maximum(shadow, cv2.warpAffine(mask, shift, SIZE))
        shadow = cv2.GaussianBlur(shadow, (0, 0), 2 + 7 * lift) * SHADOW_DEPTH * (1 - 0.35 * lift)
        # Lighter inside the ring, so the word stands out
        inside = cv2.ellipse(np.zeros_like(mask), (round(self.x), round(self.y)), (round(self.ring_size[0] * RING_WIDER * across / 2), round(self.ring_size[1] / 2)), 0, 0, 360, 1, -1)
        return colour, mask, shadow * (1 - 0.6 * cv2.GaussianBlur(inside, (0, 0), 2))

    def with_print(self, frame: np.ndarray, moves: list) -> np.ndarray:
        ink = warp_blurred(self.print, moves)
        alpha = ink[..., 3:] / 255 * (1 - is_magnet(frame)) * 0.92
        shade = frame.max(axis=2, keepdims=True) / 235
        colour = ink[..., :3] / np.maximum(ink[..., 3:] / 255, 1e-3)
        return frame * (1 - alpha) + np.clip(colour, 0, 255) * shade * alpha

    def with_ring(self, frame: np.ndarray, layer: tuple, moves: list, has_shadow: bool) -> np.ndarray:
        colour, mask, shadow = layer
        alpha = warp_blurred(mask, moves)[..., None]
        tint = warp_blurred(colour * mask[..., None], moves) / np.maximum(alpha, 1e-3)
        if has_shadow:
            frame = frame * (1 - warp_blurred(shadow, moves)[..., None])
        return frame * (1 - alpha) + tint * alpha

    def early(self, n: int) -> np.ndarray:
        """The take up to the flip."""
        frame, move = self.take[n], self.moves[n]
        if n >= EXTRA_TICK_FROM:
            box = warp(self.shadow_box if n < EXTRA_SHADOW_UNTIL else self.tick_box, move)[..., None]
            frame = frame * (1 - box) + warp(self.empty, move) * box
        if n < RING_FROM:
            return self.with_print(frame, [move])
        layer = self.ring_layer()
        # Under the wider ring: the paper without the take's ring, up to the outer edge of ours
        inside = cv2.ellipse(np.zeros(SIZE[::-1], np.float32), (round(self.x), round(self.y)), (round(self.ring_size[0] / 2 * RING_WIDER - 6), round(self.ring_size[1] / 2 - 3)), 0, 0, 360, 1, -1)
        inside = warp(cv2.GaussianBlur(inside, (0, 0), 1.2), move)[..., None]
        shaded = self.plate * (1 - layer[2][..., None])
        frame = frame * (1 - inside) + warp(shaded, move) * inside
        return self.with_ring(self.with_print(frame, [move]), layer, [move], False)

    def flipping(self, step: int) -> np.ndarray:
        """The flip and the rest after it, on the calendar as it was before the ring fell, drifting on to REF."""
        part = (step + 1) / (FLIP_FRAMES + REST_FRAMES + 1)
        move = self.moves[UNTIL] * (1 - part) + self.moves[REF] * part
        base = warp(self.take[UNTIL], move @ np.linalg.inv(self.moves[UNTIL]))
        # The calendar comes from REF, where the ring and its shadow are gone; the phone and the desk stay
        calendar = box_mask([(0, 0), (1080, 0), (1080, 1318), (0, 1318)], 6)
        base = base * (1 - calendar) + warp(self.plate, move) * calendar
        turn = np.clip((step + 1) / FLIP_FRAMES, 0, 1)
        turn = turn * turn * (3 - 2 * turn)
        layer = self.ring_layer(turn, np.sin(np.pi * turn))
        return self.with_ring(self.with_print(base, [move]), layer, [move], True)

    def late(self, n: int) -> np.ndarray:
        """The camera's move to the phone: the ring lies green on the calendar."""
        frame = self.take[n]
        if n >= CALENDAR_GONE:
            return frame
        move, before = self.moves[n], self.moves.get(n - 1, self.moves[n])
        moves = [move + (move - before) * part for part in np.linspace(-0.25, 0.25, 5)] if n > REF else [move]
        box = warp_blurred(self.tick_box, moves)[..., None]
        frame = frame * (1 - box) + warp_blurred(self.empty, moves) * box
        return self.with_ring(self.with_print(frame, moves), self.ring_layer(1.0), moves, True)


def lit_screens(take: list, corners: list) -> dict:
    """The lit screen's edges (left, top, right, bottom), easing onto the place where the video goes on."""
    screens = {}
    for n in range(REF, LAST + 1):
        light, _, colours = cv2.split(cv2.cvtColor(take[n].astype(np.uint8), cv2.COLOR_BGR2HSV))[::-1]
        _, labels, stats, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(np.uint8((light > 150) & (cv2.cvtColor(take[n].astype(np.uint8), cv2.COLOR_BGR2HSV)[..., 1] < 60)), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)))
        x, y, width, height = stats[labels[1500, 540]][:4]
        screens[n] = np.float32([x, y, x + width, y + height])
    return screens


def with_app(frame: np.ndarray, screen: np.ndarray, n: int, app: np.ndarray, end: np.ndarray) -> np.ndarray:
    height, width = app.shape[:2]
    left, top, right, bottom = screen
    flat = np.float32([[0, 0], [width, 0], [width, height], [0, height]])
    place = lambda edges: cv2.getPerspectiveTransform(flat, np.float32([[edges[0], edges[1]], [edges[2], edges[1]], [edges[2], edges[3]], [edges[0], edges[3]]]))
    grown = place((left - 1, top - 1, right + 1, bottom + 1))
    mask = cv2.GaussianBlur(cv2.warpPerspective(rounded(width, height), grown, SIZE, flags=cv2.INTER_AREA), (0, 0), 0.9)[..., None]
    settled = np.clip((n - 126) / (LAST - 3 - 126), 0, 1)
    picture = cv2.warpPerspective(app, place(screen * (1 - settled) + end * settled), SIZE, flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    glow = np.median(frame[int(top + (bottom - top) * 0.1):int(top + (bottom - top) * 0.2), int(left + 20):int(right - 20)].reshape(-1, 3), axis=0)
    opacity = np.clip((n - APP_IN[0]) / (APP_IN[1] - APP_IN[0]), 0, 1)
    # The notch goes with the glow
    lit = np.maximum(frame, glow * 0.97) * (1 - opacity) + picture * opacity
    return frame * (1 - mask) + lit * mask


def main() -> None:
    take_path = sys.argv[1]
    test_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    info = json.loads(Path("hooks/v05-flow/info.json").read_text())
    take = read_take(take_path)
    label = cv2.imread("hooks/v05-flow/label-0.png", -1).astype(np.float32)
    label[..., :3] *= label[..., 3:] / 255
    calendar = Calendar(take, np.float32(info["quads"])[:, 0], label)
    screens, app = lit_screens(take, info["corners"]), cv2.imread("shots/exam/setup-1.jpg")
    end = np.float32([*info["corners"][LAST][0], *info["corners"][LAST][2]])
    made = FLIP_FRAMES + REST_FRAMES
    total = UNTIL + 1 + made + LAST - REF + 1
    out_dir = test_dir or OUT
    shutil.rmtree(out_dir, ignore_errors=True)
    out_dir.mkdir(parents=True)

    def save(at: int) -> None:
        if at <= UNTIL:
            frame = calendar.early(at)
        elif at <= UNTIL + made:
            step = at - UNTIL - 1
            frame = calendar.flipping(step)
            waking = np.clip((step + 1 - made + WAKE_FRAMES) / (WAKE_FRAMES + 1), 0, 1)
            if waking > 0:
                part = (step + 1) / (made + 1)
                lit = with_app(calendar.late(REF), screens[REF], REF, app, end)
                frame = frame * (1 - waking) + warp(lit, calendar.moves[UNTIL] * (1 - part) + np.eye(3) * part) * waking
        else:
            n = at - UNTIL - made - 1 + REF
            frame = with_app(calendar.late(n), screens[n], n, app, end)
        cv2.imwrite(str(out_dir / f"{at:04d}.jpg"), np.clip(frame, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 95])

    wanted = [int(v) for v in sys.argv[3].split(",")] if len(sys.argv) > 3 else range(total)
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(save, wanted))
    # The take's own sound, without the ring's fall: quiet under the flip
    parts = [(0, UNTIL + 1), (UNTIL + 1, UNTIL + 1), (REF, LAST + 1)]
    speed = FPS_OUT / FPS_IN
    cut = lambda a, b: f"atrim={a / FPS_IN}:{b / FPS_IN},asetpts=PTS-STARTPTS,atempo={speed}"
    chain = f"[0:a]{cut(*parts[0])},afade=t=out:st={UNTIL / FPS_OUT - 0.1}:d=0.1,apad=pad_dur={made / FPS_OUT}[a0];[0:a]{cut(*parts[2])},afade=t=in:d=0.15[a1];[a0][a1]concat=n=2:v=0:a=1[a]"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", take_path, "-filter_complex", chain, "-map", "[a]", "-ar", "48000", str(out_dir / "sound.wav")], check=True)
    print(f"{total} frames, {total / FPS_OUT:.2f} s, flip at {(UNTIL + 1) / FPS_OUT:.2f}, camera leaves at {(UNTIL + 1 + made) / FPS_OUT:.2f}")


if __name__ == "__main__":
    main()
