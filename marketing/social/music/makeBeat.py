"""
An original upbeat tune for each social video, made from nothing but numbers: no samples, no paid API, no licence.
From marketing/social:  python music/makeBeat.py v02     writes music/v02-beat.wav
Every video has its own tune (STYLES), so watching them one after another isn't boring (owner, 2026-12-25).
Each video gives its moments: the beat drops at `drop`, a new bar starts at `end` (the end card), `bars` bars between them.
"""
import sys
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 48000
STEPS = 16

NOTES = {name: i for i, name in enumerate(["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}
rng = np.random.default_rng(8)


def hz(note: str) -> float:
    return 440 * 2 ** ((NOTES[note[:-1]] + 12 * (int(note[-1]) + 1) - 69) / 12)


def seconds(length: float) -> np.ndarray:
    return np.arange(int(length * RATE)) / RATE


def band(sound: np.ndarray, low: float | None, high: float | None) -> np.ndarray:
    if low and high:
        return sosfilt(butter(2, [low, high], "bandpass", fs=RATE, output="sos"), sound)
    return sosfilt(butter(2, low or high, "highpass" if low else "lowpass", fs=RATE, output="sos"), sound)


def faded(sound: np.ndarray, attack: float = 0.002, release: float = 0.02) -> np.ndarray:
    a, r = int(attack * RATE), int(release * RATE)
    sound = sound.copy()
    sound[:a] *= np.linspace(0, 1, a)
    sound[-r:] *= np.linspace(1, 0, r)
    return sound


def kick() -> np.ndarray:
    t = seconds(0.34)
    pitch = 48 + 130 * np.exp(-t * 38)
    body = np.sin(2 * np.pi * np.cumsum(pitch) / RATE) * np.exp(-t * 10)
    return faded(np.tanh(2.2 * body) * 0.9 + band(rng.normal(size=t.size), 2000, None) * np.exp(-t * 240) * 0.25, 0.001)


def snare() -> np.ndarray:
    t = seconds(0.26)
    noise = rng.normal(size=t.size)
    clap = sum(np.where(t >= d, np.exp(-(t - d) * 150), 0) for d in (0, 0.011, 0.022)) + np.where(t >= 0.03, np.exp(-(t - 0.03) * 22), 0)
    return faded(band(noise, 1100, 6500) * clap * 0.55 + np.sin(2 * np.pi * 195 * t) * np.exp(-t * 32) * 0.55, 0.001)


def hat(is_open: bool = False) -> np.ndarray:
    t = seconds(0.24 if is_open else 0.06)
    return faded(band(rng.normal(size=t.size), 7500, None) * np.exp(-t * (14 if is_open else 75)), 0.001, 0.01)


def bass(note: str, length: float) -> np.ndarray:
    t = seconds(length)
    f = hz(note) * (1 + 0.35 * np.exp(-t * 45))
    # The overtones carry the bass line on a phone's small speaker
    wave_ = np.tanh(2.6 * np.sin(2 * np.pi * np.cumsum(f) / RATE)) + 0.22 * np.sin(4 * np.pi * np.cumsum(f) / RATE)
    return faded(band(wave_ * np.exp(-t * 1.6), None, 900), 0.004, 0.05)


def keys(notes: list, length: float) -> np.ndarray:
    """An electric piano chord"""
    t = seconds(length)
    chord = sum(np.sin(2 * np.pi * hz(n) * t + 1.3 * np.exp(-t * 6) * np.sin(2 * np.pi * hz(n) * 2 * t) + 0.25 * np.exp(-t * 28) * np.sin(2 * np.pi * hz(n) * 7 * t)) for n in notes)
    return faded(chord / len(notes) * np.exp(-t * 2.4), 0.004, 0.06)


def pluck(note: str, length: float = 0.42) -> np.ndarray:
    """A marimba-like lead"""
    t = seconds(length)
    f = hz(note)
    return faded(np.sin(2 * np.pi * f * t) * np.exp(-t * 9) + 0.32 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 26) + 0.12 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 12), 0.002)


def stab(notes: list, length: float) -> np.ndarray:
    """A short, bright synth chord (disco)"""
    t = seconds(min(length, 0.2))
    chord = sum(sum(np.sin(2 * np.pi * hz(n) * k * t * d) / k for k in range(1, 9)) for n in notes for d in (0.997, 1.003))
    return faded(band(chord / len(notes), 250, 3200) * np.exp(-t * 11) * 0.8, 0.003, 0.03)


def guitar(note: str, length: float = 0.4) -> np.ndarray:
    """A plucked string (Karplus-Strong)"""
    period = int(RATE / hz(note))
    string = band(rng.uniform(-1, 1, period), None, 5000)
    rounds = [string]
    for _ in range(int(length * RATE / period) + 2):
        string = 0.992 * (0.5 * string + 0.5 * np.roll(string, 1))
        rounds.append(string)
    sound = np.concatenate(rounds)
    # Whole samples miss the note a little: read it at the speed that puts it in tune (the averaging adds half a sample)
    exact = np.arange(int(length * RATE)) * (period + 0.5) * hz(note) / RATE
    sound = np.interp(exact, np.arange(sound.size), sound)
    return faded(sound / np.abs(sound).max() * np.exp(-seconds(length)[: sound.size] * 5), 0.002, 0.04)


def bell(note: str, length: float = 0.7) -> np.ndarray:
    """A music-box bell"""
    t = seconds(length)
    f = hz(note)
    return faded(np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t * 9) * np.sin(2 * np.pi * f * 3.5 * t)) * np.exp(-t * 5.5) + 0.25 * np.sin(4 * np.pi * f * t) * np.exp(-t * 9), 0.002)


def synth(note: str, length: float = 0.45) -> np.ndarray:
    """A bright, wide synth pluck (dembow)"""
    t = seconds(length)
    tone = sum(sum(np.sin(2 * np.pi * hz(note) * k * d * t) * np.exp(-t * (5 + 2.6 * k)) / k for k in range(1, 10)) for d in (0.996, 1, 1.004))
    return faded(tone / 3, 0.003, 0.04)


def clarinet(note: str, length: float = 0.4) -> np.ndarray:
    """A clarinet: the odd overtones, a soft start and a little vibrato"""
    t, f = seconds(length), hz(note)
    phase = 2 * np.pi * f * t + 0.12 * np.sin(2 * np.pi * 5.5 * t) * np.clip(t / 0.15, 0, 1)
    tone = sum(np.sin(k * phase) * level for k, level in ((1, 1), (2, 0.12), (3, 0.5), (5, 0.24), (7, 0.1)))
    return faded(tone * np.exp(-t * 2.2) * 0.6, 0.012, 0.05)


def organ(notes: list[str], length: float) -> np.ndarray:
    """A short, warm house-organ stab (garage)"""
    t = seconds(max(length, 0.1))
    sound = sum(sum(np.sin(2 * np.pi * hz(n) * k * t) * level for k, level in ((1, 1), (2, 0.6), (3, 0.35), (4, 0.22), (6, 0.12))) for n in notes)
    return faded(sound / len(notes) * 0.55 * np.exp(-t * 3), 0.004, 0.05)


def vibes(note: str, length: float = 0.5) -> np.ndarray:
    """A vibraphone: a clean tone that shimmers"""
    t, f = seconds(length), hz(note)
    return faded((np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 14)) * np.exp(-t * 4) * (1 + 0.2 * np.sin(2 * np.pi * 7 * t)), 0.002, 0.04)


class Track:
    def __init__(self, length: float):
        self.sound = np.zeros((int(length * RATE), 2))

    def put(self, sound: np.ndarray, at: float, volume: float = 1.0, side: float = 0.0) -> None:
        first = int(round(at * RATE))
        piece = sound[: max(0, len(self.sound) - first)]
        angle = (side + 1) * np.pi / 4
        self.sound[first: first + piece.size] += piece[:, None] * volume * np.array([np.cos(angle), np.sin(angle)]) * np.sqrt(2)


HAT_16 = [(s, 0.17 if s % 4 == 0 else 0.13 if s % 2 == 0 else 0.07) for s in range(STEPS)]
"""
A tune: `chords` two to a bar, going round, each (notes, bass note); `riff` and `kicks` bar by bar, going round. Steps are
sixteenths, `swing` how late the odd ones come. `bass`: (step in the half bar, steps held, octaves up). `before`: the notes before the drop.
"""
STYLES = {
    # Laid-back, sunny hip-hop in C: electric piano and marimba
    "hiphop": dict(
        swing=0.18, chords=[(["E4", "G4", "B4", "D5"], "C2"), (["E4", "G4", "A4", "C5"], "A1"), (["E4", "F4", "A4", "C5"], "F1"), (["D4", "G4", "B4", "E5"], "G1")],
        chord_sound=keys, chord_steps=[(0, 6, 0.5), (6, 3, 0.36)], kicks=[[0, 7, 10], [0, 3, 10, 13]], snares=[4, 12], fill=[(15, 0.3), (14, 0.2)],
        hats=[HAT_16], open_hats=[6], bass=[(0, 5, 0), (7, 1, 0)], lead=pluck, lead_volume=0.26,
        riff=[[(0, "G5"), (2, "E5"), (3, "G5"), (6, "A5"), (8, "G5"), (11, "E5"), (14, "D5")], [(0, "C5"), (2, "D5"), (3, "E5"), (6, "G5"), (8, "A5"), (10, "G5"), (11, "E5"), (14, "G5")]],
        before=[(-9, "G4"), (-8, "E4"), (-6, "G4"), (-5, "A4"), (-3, "G4")], last=(["E4", "G4", "B4", "D5", "G5"], "C2", "C6")),
    # Bright disco-funk: four on the floor, a bass that jumps octaves, off-beat synth chords, guitar
    "disco": dict(
        swing=0.0, chords=[(["F4", "A4", "C5", "E5"], "D2"), (["F4", "G4", "B4", "D5"], "G1"), (["E4", "G4", "B4", "D5"], "C2"), (["E4", "G4", "A4", "C5"], "A1")],
        chord_sound=stab, chord_steps=[(3, 2, 0.5), (6, 2, 0.42)], kicks=[[0, 4, 8, 12]], snares=[4, 12], fill=[(13, 0.2), (14, 0.28), (15, 0.36)],
        hats=[[(s, 0.12 if s % 4 == 0 else 0.07) for s in range(STEPS) if s % 4 != 2]], open_hats=[2, 6, 10, 14], bass=[(0, 1.6, 0), (2, 1.4, 1), (4, 1.6, 0), (6, 1, 1), (7, 0.9, 1)], lead=guitar, lead_volume=0.34,
        riff=[[(0, "A5"), (3, "A5"), (4, "C6"), (6, "A5"), (8, "B5"), (11, "G5"), (14, "D5")], [(0, "E5"), (3, "G5"), (6, "B5"), (7, "A5"), (8, "G5"), (12, "E5")]],
        before=[(-12, "D4"), (-10, "F4"), (-8, "A4"), (-6, "C5"), (-4, "B4"), (-2, "D5")], last=(["E4", "G4", "B4", "D5"], "C2", "E6")),
    # Playful, bouncy trap in G: half-time clap, rolling hats, deep bass, a music box on top
    "bounce": dict(
        swing=0.0, chords=[(["E4", "G4", "B4"], "C2")] * 2 + [(["F#4", "A4", "D5"], "D2")] * 2 + [(["G4", "B4", "D5"], "E2")] * 2 + [(["D4", "G4", "B4"], "G1")] * 2,
        chord_sound=keys, chord_steps=[(0, 7, 0.3)], kicks=[[0, 6, 10], [0, 3, 10]], snares=[8], fill=[(14, 0.25), (15, 0.35)],
        hats=[[(s, 0.15 if s % 4 == 0 else 0.1) for s in range(0, 16, 2)] + [(s, 0.09) for s in (13, 14.5, 15, 15.5)], [(s, 0.15 if s % 4 == 0 else 0.1) for s in range(0, 16, 2)] + [(s, 0.09) for s in (5, 5.33, 5.67, 11)]],
        open_hats=[], bass=[(0, 5, 0), (6, 2, 0)], lead=bell, lead_volume=0.27,
        riff=[[(0, "E5"), (3, "G5"), (6, "E5"), (8, "D5"), (11, "E5")], [(0, "A5"), (3, "F#5"), (6, "D5"), (8, "E5"), (11, "F#5")], [(0, "G5"), (3, "B5"), (6, "G5"), (8, "E5"), (11, "G5"), (14, "A5")], [(0, "B5"), (3, "A5"), (6, "G5"), (8, "D5"), (12, "G5"), (14, "D5")]],
        before=[(-12, "B4"), (-9, "D5"), (-6, "B4"), (-4, "G4"), (-2, "A4")], last=(["G4", "B4", "D5"], "G1", "G6")),
    # Confident dembow in A minor: the "boom, ch, boom, chick" of reggaeton, a synth that climbs like the bag on its steps
    "dembow": dict(
        swing=0.0, chords=[(["E4", "A4", "C5"], "A1"), (["E4", "A4", "C5"], "A1"), (["F4", "A4", "C5"], "F1"), (["F4", "A4", "C5"], "F1"), (["E4", "G4", "C5"], "C2"), (["E4", "G4", "C5"], "C2"), (["D4", "G4", "B4"], "G1"), (["D4", "G4", "B4"], "G1")],
        chord_sound=stab, chord_steps=[(0, 2, 0.32), (3, 2, 0.45), (6, 2, 0.45)], kicks=[[0, 4, 8, 12]], snares=[3, 6, 11, 14], snare_volume=0.42, fill=[(13, 0.2), (15, 0.3)],
        hats=[[(s, 0.12 if s % 4 == 2 else 0.06) for s in range(0, STEPS, 2)]], open_hats=[], bass=[(0, 2.6, 0), (3, 2.6, 0), (6, 1.8, 0)], lead=synth, lead_volume=0.36,
        riff=[[(0, "A4"), (3, "C5"), (6, "E5"), (8, "A5"), (11, "G5"), (14, "E5")], [(0, "F5"), (3, "E5"), (6, "C5"), (8, "F5"), (11, "A5")], [(0, "G5"), (3, "E5"), (6, "G5"), (8, "C6"), (11, "B5"), (14, "G5")], [(0, "B5"), (3, "G5"), (6, "D5"), (8, "G5"), (11, "B5"), (14, "D6")]],
        before=[(-14, "A4"), (-11, "C5"), (-8, "A4"), (-5, "C5"), (-3, "D5"), (-1.5, "E5")], last=(["E4", "A4", "C5", "E5"], "A1", "A5")),
    # Skipping two-step garage in E minor: a kick that jumps over the beat, organ stabs, a bouncing bass and a vibraphone
    "garage": dict(
        swing=0.3, chords=[(["E4", "G4", "B4", "D5"], "E2"), (["E4", "G4", "B4", "D5"], "E2"), (["E4", "G4", "C5", "D5"], "C2"), (["F#4", "A4", "C5", "D5"], "D2")],
        chord_sound=organ, chord_steps=[(0, 1.2, 0.5), (3, 1.2, 0.6), (6, 1, 0.42)], kicks=[[0, 10], [0, 7, 10]], snares=[4, 12], fill=[(9, 0.16), (15, 0.32)],
        hats=[[(s, 0.13 if s % 4 == 2 else 0.07) for s in range(STEPS) if s % 8 != 0]], open_hats=[2, 14], bass=[(0, 1.6, 0), (3, 1, 1), (5, 1.6, 0), (7, 0.8, 0)], lead=vibes, lead_volume=0.3,
        riff=[[(0, "B5"), (3, "G5"), (5, "A5"), (8, "B5"), (11, "D6"), (14, "B5")], [(0, "G5"), (3, "E5"), (6, "G5"), (8, "A5"), (11, "F#5"), (13, "A5"), (14, "B5")]],
        before=[(-19, "E5"), (-16, "E5"), (-13, "G5"), (-10, "G5"), (-7, "A5"), (-5, "A5"), (-3, "B5"), (-1.5, "B5")], last=(["E4", "G4", "B4", "D5"], "E2", "E6")),
    # Toy-shop electro swing in F: a shuffling beat, an "oom-pah" piano, a walking bass and a cheeky clarinet
    "swing": dict(
        swing=0.36, chords=[(["F4", "A4", "C5", "D5"], "F1"), (["F4", "A4", "C5", "D5"], "D2"), (["F4", "G4", "A#4", "D5"], "G1"), (["E4", "G4", "A#4", "C5"], "C2")],
        chord_sound=keys, chord_steps=[(2, 1, 0.62), (6, 1, 0.62)], kicks=[[0, 4, 8, 12], [0, 4, 8, 12, 15]], snares=[4, 12], fill=[(13, 0.2), (14, 0.3), (15, 0.3)],
        hats=[[(s, 0.14 if s % 4 == 2 else 0.08) for s in range(STEPS) if s % 4 != 1]], open_hats=[], bass=[(0, 1.7, 0), (4, 1.7, 1)], lead=clarinet, lead_volume=0.27,
        riff=[[(0, "C5"), (2, "D5"), (3, "F5"), (6, "A5"), (7, "G5"), (8, "F5"), (11, "D5"), (12, "F5")], [(0, "G5"), (3, "A#5"), (4, "G5"), (7, "D5"), (8, "E5"), (10, "G5"), (11, "A#5"), (14, "A5")]],
        before=[(-12, "C5"), (-10, "D5"), (-9, "F5"), (-6, "C5"), (-4, "D5"), (-3, "E5")], last=(["F4", "A4", "C5", "D5"], "F1", "F5")),
}
VIDEOS = {
    "v01": dict(style="bounce", length=18.6, drop=1.47, end=15.1, bars=8),
    "v02": dict(style="hiphop", length=17.4, drop=1.5, end=14.2, bars=5),
    "v03": dict(style="disco", length=16.6, drop=1.73, end=13.1, bars=6),
    "v04": dict(style="dembow", length=18.6, drop=2.27, end=15.2, bars=5),
    "v05": dict(style="garage", length=15.9, drop=2.5, end=12.1, bars=5),
    "v08": dict(style="swing", length=16.0, drop=1.13, end=12.75, bars=6),
}


def make(style: str, length: float, drop: float, end: float, bars: int) -> np.ndarray:
    tune = STYLES[style]
    bar = (end - drop) / bars
    step = bar / STEPS
    print(f"{style}, {60 / (bar / 4):.1f} beats a minute")
    drums, low, music = Track(length), Track(length), Track(length)
    place = lambda n, s: drop + n * bar + (s + (tune["swing"] if s % 2 == 1 else 0)) * step
    turn = lambda name, n: tune[name][n % len(tune[name])]
    up = lambda note, octaves: note[:-1] + str(int(note[-1]) + octaves)

    # Before the drop: the lead alone, dull and coming closer, a rising hiss, and a breath of silence
    for s, note in tune["before"]:
        at = drop + s * step
        if at >= 0:
            near = max(0, 9 + s)
            music.put(band(tune["lead"](note), None, 900 + 160 * near), at, 0.5 + 0.03 * near)
    t = seconds(drop - step * 0.8)
    drums.put(faded(band(rng.normal(size=t.size), 1800, 9000) * (t / t[-1]) ** 3, 0.01, 0.03), 0, 0.16)

    for n in range(bars + 1):
        is_card = n == bars
        for s in turn("kicks", n):
            drums.put(kick(), place(n, s), 0.95 if s == 0 else 0.75)
        for s in tune["snares"]:
            drums.put(snare(), place(n, s), tune.get("snare_volume", 0.62), 0.05)
        if n % 2 or is_card:
            for s, volume in tune["fill"]:
                drums.put(snare(), place(n, s), volume, 0.1)
        for s, volume in turn("hats", n):
            drums.put(hat(), place(n, s), volume * rng.uniform(0.85, 1.1), -0.3)
        for s in tune["open_hats"]:
            drums.put(hat(True), place(n, s), 0.1, 0.35)
        for half in range(2):
            notes, root = turn("chords", 2 * n + half)
            for s, held, volume in tune["chord_steps"]:
                music.put(tune["chord_sound"](notes, held * step), place(n, 8 * half + s), volume, -0.15)
            for s, held, octaves in tune["bass"]:
                low.put(bass(up(root, octaves), held * step), place(n, 8 * half + s), 0.42 if octaves == 0 else 0.3)
        for s, note in turn("riff", n):
            music.put(tune["lead"](note), place(n, s), tune["lead_volume"] * (1.2 if is_card else 1), 0.25)

    # The end card is one bar and a last chord: it finishes, it doesn't just stop
    last_at = place(bars + 1, 0)
    ring = min(1.5, length - last_at - 0.02)
    notes, root, top = tune["last"]
    drums.put(kick(), last_at, 0.95)
    low.put(bass(root, ring), last_at, 0.5)
    music.put(keys(notes, ring), last_at, 0.75)
    music.put(tune["lead"](top, ring), last_at, 0.4)

    t = seconds(0.5)
    room = rng.normal(size=(t.size, 2)) * np.exp(-t * 13)[:, None]
    room = np.stack([band(room[:, c], 400, 6000) for c in range(2)], axis=1)
    room /= np.sqrt((room ** 2).sum(axis=0))
    wet = np.stack([fftconvolve(music.sound[:, c], room[:, c])[: len(music.sound)] for c in range(2)], axis=1)
    mixed = drums.sound + low.sound + music.sound + 0.2 * wet
    mixed = np.stack([band(mixed[:, c], 35, None) for c in range(2)], axis=1)
    mixed = np.tanh(mixed * 1.1)
    tail = int(0.12 * RATE)
    mixed[-tail:] *= np.linspace(1, 0, tail)[:, None]
    return mixed / np.abs(mixed).max() * 0.89


if __name__ == "__main__":
    name = sys.argv[1]
    beat = make(**VIDEOS[name])
    path = Path("music") / f"{name}-beat.wav"
    with wave.open(str(path), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(np.int16(beat * 32767).tobytes())
    print(f"wrote {path}, {len(beat) / RATE:.1f} s")
