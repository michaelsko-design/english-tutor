"""Cut the story sheets (scripts/art/renderStoryPictures.mjs) into one 16:9 WebP per story.

Reads   <sheets>/sheet-<n>.png and scripts/art/storyPictureList.json (which story is in which cell)
Writes  <out>/<mission id>-<level>.webp, 960 x 540, plus <out>/contact-<n>.png with --contact

A sheet is a 3 x 3 grid of full scenes with white gutters. Each cut is looked for near its third:
the white gutter there is measured, and the panel is what lies between two gutters. A cell without a
clean gutter on every side is reported and not written, so a bad grid can't ship half of a neighbour.

Usage:  python scripts/art/slice_story_sheet.py [sheet ...] [--sheets DIR] [--out DIR] [--contact DIR]
Needs:  Python 3.10+, Pillow and numpy
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
LIST_FILE = ROOT / "scripts" / "art" / "storyPictureList.json"
GRID = 3
WIDTH, HEIGHT = 960, 540
WHITE_MIN = 236  # darkest channel of a gutter pixel: the white is never quite even
GUTTER_SHARE = 0.985  # share of white pixels that makes a line part of a gutter
SEARCH_SHARE = 0.4  # how far from the middle of a cell to its neighbour's to look for the panel's edge
INSET = 14  # pixels trimmed off each side: the soft edge of a panel, or the thin border some sheets get
MIN_CELL_SHARE = 0.75  # a panel smaller than this share of its cell means a wrong cut


def panel_span(profile: np.ndarray, index: int) -> tuple[int, int] | None:
    """First and last line of the panel around the middle of cell `index`, or None without gutters."""
    size = len(profile)
    cell = size / GRID
    middle = round(cell * (index + 0.5))
    is_gutter = profile >= GUTTER_SHARE
    before = [y for y in range(max(0, round(middle - cell)), round(middle - cell * SEARCH_SHARE)) if is_gutter[y]]
    after = [y for y in range(round(middle + cell * SEARCH_SHARE), min(size, round(middle + cell))) if is_gutter[y]]
    start = before[-1] + 1 if before else (0 if index == 0 else None)
    end = after[0] - 1 if after else (size - 1 if index == GRID - 1 else None)
    if start is None or end is None or end - start < cell * MIN_CELL_SHARE:
        return None
    return start, end


def cut_panel(sheet: Image.Image, white: np.ndarray, row: int, col: int) -> Image.Image | None:
    """The scene of one cell, without its gutters; its rows are measured in its own column and the other way round."""
    height, width = white.shape
    col_band = white[:, round(width * (col + 0.2) / GRID): round(width * (col + 0.8) / GRID)]
    rows = panel_span(col_band.mean(axis=1), row)
    row_band = white[round(height * (row + 0.2) / GRID): round(height * (row + 0.8) / GRID), :]
    cols = panel_span(row_band.mean(axis=0), col)
    if rows is None or cols is None:
        return None
    return sheet.crop((cols[0] + INSET, rows[0] + INSET, cols[1] + 1 - INSET, rows[1] + 1 - INSET))


def to_story_size(panel: Image.Image) -> Image.Image:
    """Trims the panel to 16:9 around its middle and scales it to the app's size."""
    width, height = panel.size
    if width * HEIGHT > height * WIDTH:
        keep = round(height * WIDTH / HEIGHT)
        left = (width - keep) // 2
        panel = panel.crop((left, 0, left + keep, height))
    else:
        keep = round(width * HEIGHT / WIDTH)
        top = (height - keep) // 2
        panel = panel.crop((0, top, width, top + keep))
    return panel.resize((WIDTH, HEIGHT), Image.LANCZOS)


def slice_sheet(number: int, entries: list[dict], sheets: Path, out: Path, contact: Path | None) -> int:
    sheet = Image.open(sheets / f"sheet-{number}.png").convert("RGB")
    white = np.asarray(sheet).min(axis=2) >= WHITE_MIN
    board = Image.new("RGB", (WIDTH // 2 * GRID, HEIGHT // 2 * GRID), "red")
    written = 0
    for entry in entries:
        row, col = divmod(entry["cell"], GRID)
        panel = cut_panel(sheet, white, row, col)
        if panel is None:
            print(f"  sheet {number}: no clean gutters around {entry['id']}, not written")
            continue
        picture = to_story_size(panel)
        picture.save(out / f"{entry['id']}.webp", "WEBP", quality=82, method=6)
        board.paste(picture.resize((WIDTH // 2, HEIGHT // 2)), (col * WIDTH // 2, row * HEIGHT // 2))
        written += 1
    if contact:
        board.save(contact / f"contact-{number}.png")
    return written


def main() -> None:
    parser = argparse.ArgumentParser(description="Cut the story sheets into the app's story pictures.")
    parser.add_argument("only", nargs="*", type=int, help="sheet numbers (default: every sheet found)")
    parser.add_argument("--sheets", type=Path, default=ROOT / "art-src" / "story-sheets")
    parser.add_argument("--out", type=Path, default=ROOT / "public" / "art" / "stories")
    parser.add_argument("--contact", type=Path, help="folder for one overview picture per sheet")
    args = parser.parse_args()

    by_sheet: dict[int, list[dict]] = {}
    for entry in json.loads(LIST_FILE.read_text(encoding="utf-8")):
        by_sheet.setdefault(entry["sheet"], []).append(entry)
    numbers = args.only or [n for n in sorted(by_sheet) if (args.sheets / f"sheet-{n}.png").exists()]
    for folder in filter(None, (args.out, args.contact)):
        folder.mkdir(parents=True, exist_ok=True)
    total = sum(slice_sheet(n, by_sheet[n], args.sheets, args.out, args.contact) for n in numbers)
    print(f"{total} picture(s) from {len(numbers)} sheet(s)")


if __name__ == "__main__":
    main()
