"""
Turns the Flow take into V3's opening. The take is good but Flow painted other days than the report shows (it left
Sunday plain, painted Tuesday, and sent light from Saturday too), so this also repairs that. From marketing/social:
  python hook3d/finishReport.py hook3d/flow/from_flow/v3_take1_8f4414b7_1080p.mp4
Writes hooks/v03-film/0000.jpg ... and sound.wav. Needs hooks/v03-flow (--flow render) and hooks/v03-labels
(renderHook.mjs --video v03 --flow --at 0 --out hooks/v03-labels). Frame numbers below are the take's.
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

OUT = Path("hooks/v03-film")
FPS_IN, FPS_OUT = 24, 30
SUN, MON, TUE, WED, THU, FRI, SAT = range(7)
# Nothing happens in the first frames; in 68-73 the lights stand on the boxes like candle flames
KEEP = [(10, 68), (74, 112)]
NOTCH_UNTIL, APP_IN = 68, (64, 72)
# When each box turns orange (Sunday's is ours, at the top of its hop like the others)
ORANGE = {SUN: (25, 30), MON: (30, 34), WED: (48, 52), THU: (54, 58), FRI: (59, 62)}
TUE_CLEAN_FROM, TUE_HOP = 33, (33, 47)
LAST_CLEAN = 67
STREAKS = (74, 98)
# Shown at half speed, all is still but the phone waking: time to read the second title
SLOW = (62, 68)
FRONT = (100, 124)
UP, MARGIN = 80, 8
LABEL_FILL = 0.92
# How thick the phone's frame looks, as a part of its screen: it blurs as the camera nears
PHONE_FRAME = ((74, 78, 84), (0.056, 0.062, 0.088))


def rest_quads(quads: np.ndarray) -> np.ndarray:
    """Where the box fronts are when none of them hops: Tuesday and Saturday never do in our clip"""
    still, x = quads.copy(), quads[..., 0].mean(2)
    top = quads[..., 1].mean(2)
    for day in range(7):
        t = (x[:, day] - x[:, TUE]) / (x[:, SAT] - x[:, TUE])
        still[:, day, :, 1] += (top[:, TUE] + (top[:, SAT] - top[:, TUE]) * t - top[:, day])[:, None]
    return still


def flat_to(quad: np.ndarray) -> np.ndarray:
    w, h = FRONT
    return cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), quad.astype(np.float32))


def track(take: list, still: np.ndarray) -> np.ndarray:
    """How far each box is from its rest place, px (right, up)"""
    w, h = FRONT
    shift = np.float32([[1, 0, -MARGIN - 4], [0, 1, -MARGIN - UP], [0, 0, 1]])
    strip = lambda n, day: cv2.warpPerspective(np.uint8(take[n]), flat_to(still[n, day]) @ shift, (w + 2 * MARGIN + 8, h + 2 * MARGIN + UP + 12), flags=cv2.WARP_INVERSE_MAP | cv2.INTER_LINEAR)
    moved = np.zeros((len(take), 7, 2))
    for day in range(7):
        looks = [strip(n, day)[UP: UP + h + 2 * MARGIN, 4: 4 + w + 2 * MARGIN] for n in (5, 66)]
        for n in range(len(take)):
            found = [cv2.minMaxLoc(cv2.matchTemplate(strip(n, day), look, cv2.TM_CCOEFF_NORMED)) for look in looks]
            _, _, _, (x, y) = max(found, key=lambda f: f[1])
            scale = np.ptp(still[n, day, :, 1]) / h
            moved[n, day] = ((x - 4) * scale, (UP - y) * scale)
    # Once the camera pushes in, boxes leave the picture: the middle ones speak for all
    moved[LAST_CLEAN:] = np.median(moved[LAST_CLEAN:, [TUE, WED, THU]], axis=1)[:, None]
    return moved


def box_shape(frame: np.ndarray, quad: np.ndarray) -> np.ndarray:
    """The outline of a box around its front (its top and side too), 0..1"""
    left, top = np.int32(quad.min(0) - 50)
    left, top = max(left, 0), max(top, 0)
    part = np.uint8(frame[top: top + 260, left: left + 230]).copy()
    local = quad - [left, top]
    marks = np.full(part.shape[:2], cv2.GC_BGD, np.uint8)
    (x1, y1), (x2, y2) = np.int32(local.min(0) - [18, 32]), np.int32(local.max(0) + [12, 10])
    marks[max(y1, 0): y2, max(x1, 0): x2] = cv2.GC_PR_BGD
    cv2.fillConvexPoly(marks, np.int32(local + [[-6, -16], [6, -16], [6, 4], [-6, 4]]), cv2.GC_PR_FGD)
    cv2.fillConvexPoly(marks, np.int32(local), cv2.GC_FGD)
    cv2.grabCut(part, marks, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    rough = np.uint8((marks == cv2.GC_FGD) | (marks == cv2.GC_PR_FGD))
    solid = cv2.morphologyEx(rough, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)))
    hull = cv2.convexHull(np.argwhere(solid)[:, ::-1].astype(np.int32))
    shape = np.zeros(frame.shape[:2], np.float32)
    cv2.fillConvexPoly(shape, hull + np.int32([left, top]), 1)
    return shape


def ramp(n: float, span: tuple) -> float:
    k = float(np.clip((n - span[0]) / (span[1] - span[0]), 0, 1))
    return k * k * (3 - 2 * k)


def mixed(under: np.ndarray, over: np.ndarray, mask: np.ndarray, blur: float = 1.0) -> np.ndarray:
    x, y, w, h = cv2.boundingRect(np.uint8(mask > 0))
    if w == 0:
        return under
    pad = int(blur * 4) + 1
    part = (slice(max(y - pad, 0), y + h + pad), slice(max(x - pad, 0), x + w + pad))
    soft = cv2.GaussianBlur(np.float32(mask[part]), (0, 0), blur)[..., None]
    result = under.copy()
    result[part] = under[part] * (1 - soft) + over[part] * soft
    return result


def painted(frame: np.ndarray, shape: np.ndarray, orange: np.ndarray) -> np.ndarray:
    """The same wooden box painted orange: the light on it stays, its grain nearly goes"""
    x, y, w, h = cv2.boundingRect(np.uint8(shape > 0))
    if w == 0:
        return frame
    part = (slice(max(y - 20, 0), y + h + 20), slice(max(x - 20, 0), x + w + 20))
    whole, frame, shape = frame, frame[part], shape[part]
    grey = frame.mean(axis=2)
    weight = cv2.GaussianBlur(shape, (0, 0), 5) + 1e-3
    broad = cv2.GaussianBlur(grey * shape, (0, 0), 5) / weight
    middle = np.median(grey[shape > 0.5])
    shade = np.clip(broad / middle, 0.3, 1.25) * np.clip(grey / np.maximum(broad, 1), 0.6, 1.3) ** 0.35
    result = whole.copy()
    result[part] = orange * shade[..., None]
    return result


def moved_from(source: np.ndarray, from_quad: np.ndarray, to_quad: np.ndarray) -> np.ndarray:
    move = cv2.getPerspectiveTransform(np.float32(from_quad), np.float32(to_quad))
    return cv2.warpPerspective(source, move, (source.shape[1], source.shape[0]), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def wall_move(source: np.ndarray, target: np.ndarray, source_edge: int, target_edge: int):
    sift, found = cv2.SIFT_create(2500, contrastThreshold=0.006), []
    for frame, edge in ((source, source_edge), (target, target_edge)):
        points, looks = sift.detectAndCompute(np.uint8(frame[250:1300, : max(edge, 30)]), None)
        found.append((np.float32([p.pt for p in points]).reshape(-1, 2) + [0, 250], looks))
    (from_points, a), (to_points, b) = found
    if a is None or b is None or len(b) < 8:
        return None, 0
    pairs = [p[0] for p in cv2.BFMatcher().knnMatch(a, b, 2) if len(p) == 2 and p[0].distance < 0.78 * p[1].distance]
    if len(pairs) < 8:
        return None, len(pairs)
    # The camera only moves in: scale, slide and a hair of turn. Steadier than a free perspective from few points
    move, fits = cv2.estimateAffinePartial2D(from_points[[m.queryIdx for m in pairs]], to_points[[m.trainIdx for m in pairs]], ransacReprojThreshold=2.5)
    return move, int(fits.sum()) if fits is not None else 0


def without_saturday_streak(n: int, frame: np.ndarray, clean: np.ndarray, corners: np.ndarray, friday: np.ndarray, saturday: np.ndarray):
    """Lays clean wall where Saturday's light was. Also returns which light on the phone's screen may stay"""
    height, width = frame.shape[:2]
    quad = np.float32(corners[n])
    # Where the wall ends: the phone's frame grows with the phone
    edge = int(quad[[0, 3], 0].min() - np.interp(n, *PHONE_FRAME) * np.ptp(quad[:, 0]))
    keep = np.ones((height, width), np.float32)
    move, fits = wall_move(clean, frame, int(np.float32(corners[LAST_CLEAN])[[0, 3], 0].min()) - 40, edge - 12)
    is_sure = move is not None and fits >= 24
    # Further in, too few details match: the thin light is then simply closed from its two sides
    plate = cv2.warpAffine(clean, move, (width, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE) if is_sure else frame
    yellow = lambda f: f[..., 2] - f[..., 0]
    still = yellow(plate) if is_sure else np.float32(cv2.medianBlur(np.uint8(np.clip(yellow(frame) + 60, 0, 255)), 71)) - 60
    lit = np.zeros((height, width), bool)
    lit[820:1420, : max(edge, 1)] = (cv2.GaussianBlur(yellow(frame) - still, (0, 0), 1.2) > np.interp(n, [74, 82, 92], [34, 14, 7]))[820:1420, : max(edge, 1)]
    if is_sure:
        # The middle of the light is white, not yellow
        glow = cv2.GaussianBlur((frame - plate)[..., 1:].sum(axis=2), (0, 0), 1.2) > np.interp(n, [74, 82], [90, 60])
        lit[820:1420, : max(edge, 1)] |= glow[820:1420, : max(edge, 1)]
    # Both lights rise from their boxes and bend to the phone like a quarter of an ellipse; Saturday's is the outer one
    base_x, base_y = friday[:, 0].mean(), friday[:, 1].min() - 25
    other_crossing = int(np.interp(n, [77, 82, 86, 91], [1097, 1089, 1097, 1140]))
    crossing = int(np.interp(n, [77, 86, 91], [937, 937, 947]))
    middle = (crossing + other_crossing) / 2
    # The phone's edge: the same columns a little lower, where no light crosses it (higher up are the side buttons); at first the glow reaches there too, so from well above
    strip = slice(max(edge - 2, 0), int(quad[[0, 3], 0].min()) + 4)
    calm_rows = np.r_[crossing + 48: int(middle) + 12]
    calm = np.percentile(frame[calm_rows][:, strip], 40, axis=0) if n > 79 else np.percentile(frame[700:800][:, strip], 50, axis=0)
    fade = np.exp(-(np.maximum(np.abs(np.arange(height) - crossing) - 34, 0) / 8.0) ** 2)[:, None, None]
    fade[int(middle) + 10:] = 0
    if n >= 76:
        frame = frame.copy()
        frame[:, strip] = frame[:, strip] * (1 - fade) + calm * fade
    rows, columns = np.mgrid[0:height, 0:width]
    far = ((edge - columns) / max(edge - base_x, 60)) ** 2 + ((base_y - rows) / (base_y - other_crossing)) ** 2
    own = ((edge - columns) / max(edge - saturday[:, 0].mean(), 60)) ** 2 + ((base_y - rows) / (base_y - crossing)) ** 2
    streak, others = np.uint8(lit & (far > 1.55) & (np.abs(own - 1) < 0.4)), np.uint8(lit & (far <= 1.55))
    if streak.sum() < 40:
        return frame, keep, "no streak"
    disc = lambda size: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))
    gone = cv2.dilate(streak, disc(37 if is_sure else 25)) & (1 - cv2.dilate(others, disc(15)))
    gone[:, max(edge - 1, 1):] = 0
    if is_sure:
        calm_wall = 1 - np.maximum(gone, cv2.dilate(others, disc(25)))
        tone = lambda f: cv2.GaussianBlur(cv2.resize(f * calm_wall[..., None], (135, 240), interpolation=cv2.INTER_AREA), (0, 0), 4)
        gain = cv2.resize(np.clip(tone(frame) / np.maximum(tone(plate), 1), 0.85, 1.2), (width, height))
        result = mixed(frame, plate * gain, gone, 2.5)
    else:
        area = (slice(800, 1440), slice(0, max(edge - 2, 8)))
        closed = frame.copy()
        closed[area] = cv2.inpaint(np.uint8(np.clip(frame[area], 0, 255)), gone[area].copy(order="C"), 7, cv2.INPAINT_TELEA)
        result = mixed(frame, closed, gone, 1.0)
    if n < 76:
        return result, keep, f"{fits} fits"
    goal_x, goal_y = width / 2, quad[:, 1].mean() + 0.03 * np.ptp(quad[:, 1])
    x = np.arange(width, dtype=np.float32)
    along = np.clip((x - quad[0, 0]) / (goal_x - quad[0, 0]), 0, 1)
    line = goal_y - 12 + (middle - goal_y + 12) * (1 - along) ** 1.6
    above = np.arange(height, dtype=np.float32)[:, None] < line[None]
    keep[above & (x[None] < goal_x - 30)] = 0
    return result, cv2.GaussianBlur(keep, (0, 0), 4), f"{fits} fits, reaches the phone"


def lettered(frame: np.ndarray, quad: np.ndarray, plain: np.ndarray, ticked: np.ndarray, orange: float) -> np.ndarray:
    # Only the piece of the picture around the box
    left, top = np.maximum(np.int32(quad.min(0)) - 8, 0)
    piece = (slice(top, min(int(quad[:, 1].max()) + 8, frame.shape[0])), slice(left, min(int(quad[:, 0].max()) + 8, frame.shape[1])))
    whole, frame, quad = frame.copy(), frame[piece], quad - [left, top]
    size = (frame.shape[1], frame.shape[0])
    grown = quad.mean(0) + (quad - quad.mean(0)) * LABEL_FILL
    h, w = plain.shape[:2]
    to_box = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), np.float32(grown))
    for label, opacity in ((plain, max(0.0, 1 - 2 * orange)), (ticked, max(0.0, 2 * orange - 1))):
        if opacity == 0:
            continue
        alpha = cv2.GaussianBlur(cv2.warpPerspective(np.float32(label[..., 3]) / 255, to_box, size, flags=cv2.INTER_AREA), (0, 0), 0.8)[..., None] * opacity
        colour = np.float32([246, 250, 255]) if label is ticked else np.float32([30, 44, 70])
        # A little of the box's own light and grain shows through, as in print
        frame = frame * (1 - alpha * 0.95) + colour * alpha * 0.95
    whole[piece] = frame
    return whole


def slow_down(folder: Path, order: list) -> None:
    pictures = [cv2.imread(str(folder / f"{i:04d}.jpg")) for i in range(len(order))]
    shown = []
    for i, n in enumerate(order):
        shown.append(pictures[i])
        if SLOW[0] <= n < min(SLOW[1], KEEP[0][1] - 1):
            shown.append(cv2.addWeighted(pictures[i], 0.5, pictures[i + 1], 0.5, 0))
    for i, picture in enumerate(shown):
        cv2.imwrite(str(folder / f"{i:04d}.jpg"), picture, [cv2.IMWRITE_JPEG_QUALITY, 95])
    print(f"{len(shown)} frames, {len(shown) / FPS_OUT:.2f} s")


def main() -> None:
    take_path = sys.argv[1]
    test_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else None
    info = json.loads(Path("hooks/v03-flow/info.json").read_text())
    app = cv2.imread("shots/report/home-tile.jpg")
    labels = [cv2.imread(f"hooks/v03-labels/label-{i}.png", cv2.IMREAD_UNCHANGED) for i in range(14)]
    take = read_take(take_path)
    still = rest_quads(np.float32(info["quads"]))
    moved = track(take, still)
    front = lambda n, day: still[n, day] + [moved[n, day, 0], -moved[n, day, 1]]
    # A box that Flow made hop is, at rest, where the camera's drift has the others
    calm = lambda n, day: still[n, day] + (moved[n, TUE] * [1, -1] if n >= LAST_CLEAN else 0)
    sunday, tuesday, saturday = box_shape(take[10], front(10, SUN)), box_shape(take[66], front(66, TUE)), box_shape(take[66], front(66, SAT))
    orange = np.median(take[66][cv2.fillConvexPoly(np.zeros(take[0].shape[:2], np.uint8), np.int32(front(66, MON)), 1) > 0], axis=0)
    order = [n for a, b in KEEP for n in range(a, b)]
    out_dir = test_dir or OUT
    shutil.rmtree(out_dir, ignore_errors=True)
    out_dir.mkdir(parents=True)

    def boxes_and_app(n: int) -> np.ndarray:
        frame, keep = take[n], 1.0
        if STREAKS[0] <= n < STREAKS[1]:
            frame, keep, note = without_saturday_streak(n, frame, take[LAST_CLEAN], info["corners"], front(n, FRI), front(n, SAT))
            keep = keep[..., None]
            print(n, note)
        if n >= TUE_HOP[0]:
            wood = moved_from(take[TUE_CLEAN_FROM], front(TUE_CLEAN_FROM, TUE), calm(n, TUE))
            if n <= TUE_HOP[1]:
                (x1, y1), (x2, y2) = np.int32(calm(n, TUE).min(0)), np.int32(calm(n, TUE).max(0))
                column = np.zeros(frame.shape[:2], np.float32)
                column[y1 - 92: y2 + 26, x1 - 13: x2 + 9] = 1
                frame = mixed(frame, wood, column, 1.5)
            else:
                shape = moved_from(cv2.dilate(tuesday, np.ones((3, 3))), front(66, TUE), calm(n, TUE))
                frame = mixed(frame, wood, shape)
        if n >= LAST_CLEAN:
            frame = mixed(frame, moved_from(take[66], front(66, SAT), front(n, SAT)), moved_from(saturday, front(66, SAT), front(n, SAT)))
        done = ramp(n, ORANGE[SUN])
        if done and front(n, SUN)[0, 0] < 1080:
            shape = moved_from(sunday, front(10, SUN), front(n, SUN))
            frame = mixed(frame, painted(frame, shape, orange), shape * done)
        for day in range(7):
            place_now = calm(n, day) if day == TUE else front(n, day)
            if place_now[:, 0].max() > 0 and place_now[:, 0].min() < 1080 and place_now[:, 1].min() < 1920:
                frame = lettered(frame, place_now, labels[2 * day], labels[2 * day + 1], ramp(n, ORANGE[day]) if day in ORANGE else 0.0)
        return finish(frame, n, info["corners"], app, NOTCH_UNTIL, APP_IN, 1.0, keep)

    def save(place: int) -> None:
        n = order[place]
        name = f"t{n:04d}.jpg" if test_dir else f"{place:04d}.jpg"
        cv2.imwrite(str(out_dir / name), np.clip(boxes_and_app(n), 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 95])

    # A test folder gets only the frames named after it
    places = [i for i, n in enumerate(order) if len(sys.argv) < 4 or str(n) in sys.argv[3].split(",")]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(save, places))
    if not test_dir:
        slow_down(out_dir, order)
    speed = FPS_OUT / FPS_IN
    pieces = [(KEEP[0][0], SLOW[0], speed), (SLOW[0], KEEP[0][1], speed / 2), (*KEEP[1], speed)]
    cuts = ";".join(f"[0:a]atrim={a / FPS_IN}:{b / FPS_IN},asetpts=PTS-STARTPTS,atempo={tempo}[p{k}]" for k, (a, b, tempo) in enumerate(pieces))
    joined = "".join(f"[p{k}]" for k in range(len(pieces)))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", take_path, "-filter_complex", f"{cuts};{joined}concat=n={len(pieces)}:v=0:a=1[a]", "-map", "[a]", "-ar", "48000", str(out_dir / "sound.wav")], check=True)


if __name__ == "__main__":
    main()
